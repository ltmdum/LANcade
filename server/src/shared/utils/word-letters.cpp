#include "shared/utils/word-letters.hpp"

#include <algorithm>
#include <string>
#include <string_view>
#include <vector>

#include "http/text.hpp"

namespace lancade {
namespace {

/**
 * @brief Text trimmed and uppercased, within ASCII, as JavaScript's `trim` and `toUpperCase`.
 * @param text The text.
 * @return It, trimmed and uppercased.
 */
std::string trimmed_upper(std::string_view text) {
  std::string upper(http::trim(text, http::kWhitespace));
  std::ranges::transform(upper, upper.begin(), [](char c) {
    return c >= 'a' && c <= 'z' ? static_cast<char>(c - 'a' + 'A') : c;
  });
  return upper;
}

}  // namespace

bool can_form_word_from_tiles(std::string_view word, const std::vector<std::string>& tiles) {
  const std::string letters = trimmed_upper(word);
  // The tiles' letters not used yet. A tile of more than one letter never matches one.
  std::string left;
  for (const std::string& tile : tiles) {
    if (const std::string letter = trimmed_upper(tile); letter.size() == 1) {
      left += letter;
    }
  }
  for (const char letter : letters) {
    const std::size_t tile = left.find(letter);
    if (letter < 'A' || letter > 'Z' || tile == std::string::npos) {
      return false;
    }
    left.erase(tile, 1);
  }
  return !letters.empty();
}

}  // namespace lancade
