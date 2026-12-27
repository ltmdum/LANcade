// The word lists games read, which the server owns.
#pragma once

#include <cstddef>
#include <functional>
#include <map>
#include <optional>
#include <string>
#include <vector>

#include "http/file-source.hpp"
#include "shared/utils/random.hpp"

namespace lancade {

/// The word lists games read, owned by the server and reached through each game's context, in
/// place of Node's module-level cache. The common words are built in; the others are read from
/// `WORDS_DATA_DIR` the first time a game asks for them, then kept for the server's life.
class WordLists {
 public:
  /**
   * @brief Word lists, none read yet.
   * @param files Where the lists are read. It must outlive them.
   * @param folder `WORDS_DATA_DIR`: the folder holding `words-<n>.json` and
   * `answer-words-<n>.json`.
   */
  WordLists(const http::FileSource& files, std::string folder);

  /**
   * @brief Every word of a length, against which guesses are checked: `words-<length>.json`.
   * @param length How many letters.
   * @return The words, uppercase. They last as long as these lists.
   * @throws std::runtime_error When the file isn't there or can't be read.
   * @throws nlohmann::ordered_json::exception When it isn't a JSON array of text.
   */
  [[nodiscard]] const std::vector<std::string>& words_of_length(std::size_t length);

  /**
   * @brief The common words of a length, from which answers are picked:
   * `answer-words-<length>.json`.
   * @param length How many letters.
   * @return The words, uppercase. They last as long as these lists.
   * @throws std::runtime_error When the file isn't there or can't be read.
   * @throws nlohmann::ordered_json::exception When it isn't a JSON array of text.
   */
  [[nodiscard]] const std::vector<std::string>& answer_words_of_length(std::size_t length);

  /**
   * @brief The everyday words Undercover Agent and Double Bluff draw from:
   * `data/words/common-words.json`, built in.
   * @return The words, lowercase. They last as long as these lists.
   */
  [[nodiscard]] const std::vector<std::string>& common_words();

 private:
  /**
   * @brief A list from the folder, read the first time it's asked for.
   * @param name Its file's name.
   * @return The list.
   */
  const std::vector<std::string>& read(const std::string& name);

  const http::FileSource* files_;
  std::string folder_;
  /// The lists read so far, by file name.
  std::map<std::string, std::vector<std::string>, std::less<>> lists_;
  std::optional<std::vector<std::string>> common_words_;
};

/**
 * @brief Picks a word at random, as far into the list as the random number is from 0 to 1.
 * @param words The words to pick from.
 * @param random Where the random number comes from.
 * @return The word.
 * @throws std::out_of_range When there are no words.
 */
[[nodiscard]] std::string pick_random_word(const std::vector<std::string>& words, Random& random);

/**
 * @brief Picks a word at random from those not used yet this session. Once every word has been
 * used, the used words are forgotten and the pick is from them all.
 * @param words The words to pick from.
 * @param used_words The words used this session; the caller remembers the word picked.
 * @param random Where the random number comes from.
 * @return The word.
 */
[[nodiscard]] std::string select_random_word(const std::vector<std::string>& words,
                                             std::vector<std::string>& used_words, Random& random);

/**
 * @brief Draws a word not used yet this session, as `select_random_word` picks it, and
 * remembers it.
 * @param words The words to draw from.
 * @param used_words The words used this session, such as a game's remembered list; it gains the
 * word drawn.
 * @param random Where the random number comes from.
 * @return The word.
 */
[[nodiscard]] std::string draw_unused_word(const std::vector<std::string>& words,
                                           std::vector<std::string>& used_words, Random& random);

}  // namespace lancade
