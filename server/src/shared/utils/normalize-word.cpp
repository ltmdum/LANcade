#include "shared/utils/normalize-word.hpp"

#include <algorithm>
#include <string>
#include <string_view>

#include "shared/utils/js-string.hpp"

namespace lancade {

std::string normalize_word(std::string_view word) { return js_to_lower_case(js_trim(word)); }

std::string uppercase_word(std::string_view word) {
  std::string upper(js_trim(word));
  std::ranges::transform(upper, upper.begin(), [](char c) {
    return c >= 'a' && c <= 'z' ? static_cast<char>(c - 'a' + 'A') : c;
  });
  return upper;
}

}  // namespace lancade
