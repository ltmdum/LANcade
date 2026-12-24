#include "shared/utils/normalize-word.hpp"

#include <algorithm>
#include <string>
#include <string_view>

#include "http/text.hpp"

namespace lancade {

std::string normalize_word(std::string_view word) {
  std::string normalized(http::trim(word, http::kWhitespace));
  std::ranges::transform(normalized, normalized.begin(), [](char c) {
    return c >= 'A' && c <= 'Z' ? static_cast<char>(c - 'A' + 'a') : c;
  });
  return normalized;
}

std::string uppercase_word(std::string_view word) {
  std::string upper(http::trim(word, http::kWhitespace));
  std::ranges::transform(upper, upper.begin(), [](char c) {
    return c >= 'a' && c <= 'z' ? static_cast<char>(c - 'a' + 'A') : c;
  });
  return upper;
}

}  // namespace lancade
