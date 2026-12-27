// The word lists games read.
#include "shared/utils/word-list.hpp"

#include <algorithm>
#include <catch2/catch_test_macros.hpp>
#include <cstddef>
#include <fstream>
#include <nlohmann/json.hpp>
#include <stdexcept>
#include <string>
#include <vector>

#include "http/fake-files.hpp"
#include "http/file-source.hpp"
#include "shared/utils/fake-random.hpp"

namespace lancade {
namespace {

/**
 * @brief Whether every word is uppercase, of one length.
 * @param words The words.
 * @param length The length.
 * @return True when they are.
 */
bool uppercase_of_length(const std::vector<std::string>& words, std::size_t length) {
  return std::ranges::all_of(words, [length](const std::string& word) {
    return word.size() == length &&
           std::ranges::all_of(word, [](char letter) { return letter >= 'A' && letter <= 'Z'; });
  });
}

TEST_CASE("The repo's lists have 12578 five-letter words, and five- and nine-letter answers") {
  const http::DiskFiles files;
  WordLists lists(files, LANCADE_WORDS_DATA_DIR);

  CHECK(lists.words_of_length(5).size() == 12578);
  CHECK(uppercase_of_length(lists.words_of_length(5), 5));
  CHECK(lists.answer_words_of_length(5).size() > 1000);
  CHECK(uppercase_of_length(lists.answer_words_of_length(5), 5));
  CHECK(lists.answer_words_of_length(9).size() > 1000);
  CHECK(uppercase_of_length(lists.answer_words_of_length(9), 9));
}

TEST_CASE("A word list is read from its folder the first time it's needed, then kept") {
  http::testing::FakeFiles files;
  WordLists lists(files, "words");
  files.add("words/words-4.json", R"(["WORD"])");

  const std::vector<std::string>& words = lists.words_of_length(4);
  files.add("words/words-4.json", R"(["DROW"])");

  CHECK(words == std::vector<std::string>{"WORD"});
  CHECK(&lists.words_of_length(4) == &words);
}

TEST_CASE("A word list that isn't in its folder is an error") {
  const http::testing::FakeFiles files;
  WordLists lists(files, "words");

  CHECK_THROWS_AS(lists.answer_words_of_length(9), std::runtime_error);
}

TEST_CASE("The common words are data/words/common-words.json, built in") {
  std::ifstream file(LANCADE_WORDS_DATA_DIR "/common-words.json");
  const http::testing::FakeFiles files;
  WordLists lists(files, "words");

  CHECK(lists.common_words() ==
        nlohmann::ordered_json::parse(file).get<std::vector<std::string>>());
}

TEST_CASE("pick_random_word picks the word as far into the list as the random number says") {
  testing::FakeRandom random({0, 0.5, 0.99});
  const std::vector<std::string> words{"ALPHA", "BETA", "GAMMA"};

  CHECK(pick_random_word(words, random) == "ALPHA");
  CHECK(pick_random_word(words, random) == "BETA");
  CHECK(pick_random_word(words, random) == "GAMMA");
}

TEST_CASE("Once every secret word has been used, the list starts afresh") {
  testing::FakeRandom random({0.75});
  const std::vector<std::string> words{"apple", "pear"};
  std::vector<std::string> used{"pear", "apple"};

  CHECK(select_random_word(words, used, random) == "pear");
  CHECK(used.empty());
}

}  // namespace
}  // namespace lancade
