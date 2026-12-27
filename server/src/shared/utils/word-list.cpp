#include "shared/utils/word-list.hpp"

#include <cstddef>
#include <functional>
#include <set>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "http/file-source.hpp"
#include "shared/utils/common-words.hpp"
#include "shared/utils/json-object.hpp"
#include "shared/utils/random.hpp"

namespace lancade {

WordLists::WordLists(const http::FileSource& files, std::string folder)
    : files_(&files), folder_(std::move(folder)) {}

const std::vector<std::string>& WordLists::words_of_length(std::size_t length) {
  return read("words-" + std::to_string(length) + ".json");
}

const std::vector<std::string>& WordLists::answer_words_of_length(std::size_t length) {
  return read("answer-words-" + std::to_string(length) + ".json");
}

const std::vector<std::string>& WordLists::common_words() {
  if (!common_words_) {
    common_words_ = parse_text_list(kCommonWordsJson);
  }
  return *common_words_;
}

const std::vector<std::string>& WordLists::read(const std::string& name) {
  if (const auto found = lists_.find(name); found != lists_.end()) {
    return found->second;
  }
  const std::string path = folder_ + "/" + name;
  const auto json = http::read_whole_file(*files_, path);
  if (!json) {
    throw std::runtime_error("Word list not found: " + path);
  }
  return lists_.emplace(name, parse_text_list(*json)).first->second;
}

std::string pick_random_word(const std::vector<std::string>& words, Random& random) {
  return pick_random(words, random);
}

std::string select_random_word(const std::vector<std::string>& words,
                               std::vector<std::string>& used_words, Random& random) {
  const std::set<std::string_view, std::less<>> used(used_words.begin(), used_words.end());
  std::vector<std::string> available;
  for (const std::string& word : words) {
    if (!used.contains(word)) {
      available.push_back(word);
    }
  }
  if (available.empty()) {
    used_words.clear();
    return pick_random_word(words, random);
  }
  return pick_random_word(available, random);
}

std::string draw_unused_word(const std::vector<std::string>& words,
                             std::vector<std::string>& used_words, Random& random) {
  std::string word = select_random_word(words, used_words, random);
  used_words.push_back(word);
  return word;
}

}  // namespace lancade
