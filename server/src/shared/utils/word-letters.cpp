#include "shared/utils/word-letters.hpp"

#include <string>
#include <string_view>
#include <vector>

#include "shared/utils/normalize-word.hpp"

namespace lancade {

bool can_form_word_from_tiles(std::string_view word, const std::vector<std::string>& tiles) {
  const std::string letters = uppercase_word(word);
  // The tiles' letters not used yet. A tile of more than one letter never matches one.
  std::string left;
  for (const std::string& tile : tiles) {
    if (const std::string letter = uppercase_word(tile); letter.size() == 1) {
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
