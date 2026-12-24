#include "shared/utils/word-similarity.hpp"

#include <algorithm>
#include <bit>
#include <cstddef>
#include <string>
#include <string_view>
#include <vector>

namespace lancade {
namespace {

/**
 * @brief Text as JavaScript holds it, in UTF-16 code units.
 * @param text The text, UTF-8.
 * @return Its code units.
 */
std::u16string utf16(std::string_view text) {
  std::u16string units;
  for (std::size_t at = 0; at < text.size();) {
    const auto lead = static_cast<unsigned char>(text[at]);
    // How many bytes the character takes: its first byte's leading ones, or one for ASCII and
    // for a stray continuation byte.
    const auto length = std::min<std::size_t>(std::max(std::countl_one(lead), 1), text.size() - at);
    char32_t point = length == 1 ? lead : lead & (0x7FU >> length);
    for (std::size_t next = 1; next < length; ++next) {
      point = (point << 6U) | (static_cast<unsigned char>(text[at + next]) & 0x3FU);
    }
    at += length;
    if (point < 0x10000U) {
      units += static_cast<char16_t>(point);
    } else {
      point -= 0x10000U;
      units += static_cast<char16_t>(0xD800U + (point >> 10U));
      units += static_cast<char16_t>(0xDC00U + (point & 0x3FFU));
    }
  }
  return units;
}

/**
 * @brief The Damerau-Levenshtein distance between two words, as code units.
 * @param a A word.
 * @param b Another word.
 * @return The edit distance.
 */
std::size_t distance(const std::u16string& a, const std::u16string& b) {
  const std::size_t width = b.size() + 1;
  std::vector<std::size_t> matrix((a.size() + 1) * width);
  const auto cell = [&matrix, width](std::size_t i, std::size_t j) -> std::size_t& {
    return matrix[(i * width) + j];
  };
  for (std::size_t i = 0; i <= a.size(); ++i) {
    cell(i, 0) = i;
  }
  for (std::size_t j = 0; j <= b.size(); ++j) {
    cell(0, j) = j;
  }
  for (std::size_t i = 1; i <= a.size(); ++i) {
    for (std::size_t j = 1; j <= b.size(); ++j) {
      const std::size_t cost = a[i - 1] == b[j - 1] ? 0 : 1;
      cell(i, j) = std::min({cell(i - 1, j) + 1, cell(i, j - 1) + 1, cell(i - 1, j - 1) + cost});
      if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1]) {
        cell(i, j) = std::min(cell(i, j), cell(i - 2, j - 2) + cost);
      }
    }
  }
  return cell(a.size(), b.size());
}

}  // namespace

std::size_t damerau_levenshtein_distance(std::string_view a, std::string_view b) {
  return distance(utf16(a), utf16(b));
}

double calculate_similarity(std::string_view word1, std::string_view word2) {
  const std::u16string a = utf16(word1);
  const std::u16string b = utf16(word2);
  const std::size_t longest = std::max(a.size(), b.size());
  if (longest == 0) {
    return 1;
  }
  return 1 - (static_cast<double>(distance(a, b)) / static_cast<double>(longest));
}

}  // namespace lancade
