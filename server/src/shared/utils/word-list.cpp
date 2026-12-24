#include "shared/utils/word-list.hpp"

#include <cstddef>
#include <nlohmann/json.hpp>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "http/file-source.hpp"
#include "shared/utils/common-words.hpp"
#include "shared/utils/random.hpp"

namespace lancade {
namespace {

/**
 * @brief Reads a word list's JSON.
 * @param json A JSON array of words.
 * @return The words.
 * @throws nlohmann::json::exception When it isn't a JSON array of text.
 */
std::vector<std::string> parse_words(std::string_view json) {
  return nlohmann::json::parse(json).get<std::vector<std::string>>();
}

}  // namespace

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
    common_words_ = parse_words(kCommonWordsJson);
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
  return lists_.emplace(name, parse_words(*json)).first->second;
}

std::string pick_random_word(const std::vector<std::string>& words, Random& random) {
  return words.at(static_cast<std::size_t>(random.next() * static_cast<double>(words.size())));
}

}  // namespace lancade
