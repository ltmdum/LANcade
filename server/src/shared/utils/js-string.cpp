#include "shared/utils/js-string.hpp"

#include <utf8proc.h>

#include <algorithm>
#include <array>
#include <cstddef>
#include <iterator>
#include <ranges>
#include <string>
#include <string_view>
#include <vector>

namespace lancade {
namespace {

/// The whitespace JavaScript's `trim` drops.
constexpr std::array<utf8proc_int32_t, 25> kJsWhitespace{
    0x09,   0x0A,   0x0B,   0x0C,   0x0D,   0x20,   0xA0,   0x1680, 0x2000,
    0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009,
    0x200A, 0x2028, 0x2029, 0x202F, 0x205F, 0x3000, 0xFEFF};

/// İ, which JavaScript lowercases as two characters.
constexpr utf8proc_int32_t kCapitalIWithDot = 0x130;

/// Σ, which JavaScript lowercases as ς where it ends a word.
constexpr utf8proc_int32_t kCapitalSigma = 0x3A3;

/// ς.
constexpr utf8proc_int32_t kFinalSigma = 0x3C2;

/// A character JavaScript uppercases as more than one.
struct SpecialUpper {
  /// Its code point.
  utf8proc_int32_t code = 0;
  /// Its uppercase, UTF-8.
  std::string_view upper;
};

/// Every character JavaScript uppercases as more than one, by code point: the unconditional
/// uppercase mappings of Unicode's SpecialCasing.txt, which utf8proc leaves out.
constexpr std::array<SpecialUpper, 102> kSpecialUpper{{
    {0x00DF, "SS"},
    {0x0149, "\u02BCN"},
    {0x01F0, "J\u030C"},
    {0x0390, "\u0399\u0308\u0301"},
    {0x03B0, "\u03A5\u0308\u0301"},
    {0x0587, "\u0535\u0552"},
    {0x1E96, "H\u0331"},
    {0x1E97, "T\u0308"},
    {0x1E98, "W\u030A"},
    {0x1E99, "Y\u030A"},
    {0x1E9A, "A\u02BE"},
    {0x1F50, "\u03A5\u0313"},
    {0x1F52, "\u03A5\u0313\u0300"},
    {0x1F54, "\u03A5\u0313\u0301"},
    {0x1F56, "\u03A5\u0313\u0342"},
    {0x1F80, "\u1F08\u0399"},
    {0x1F81, "\u1F09\u0399"},
    {0x1F82, "\u1F0A\u0399"},
    {0x1F83, "\u1F0B\u0399"},
    {0x1F84, "\u1F0C\u0399"},
    {0x1F85, "\u1F0D\u0399"},
    {0x1F86, "\u1F0E\u0399"},
    {0x1F87, "\u1F0F\u0399"},
    {0x1F88, "\u1F08\u0399"},
    {0x1F89, "\u1F09\u0399"},
    {0x1F8A, "\u1F0A\u0399"},
    {0x1F8B, "\u1F0B\u0399"},
    {0x1F8C, "\u1F0C\u0399"},
    {0x1F8D, "\u1F0D\u0399"},
    {0x1F8E, "\u1F0E\u0399"},
    {0x1F8F, "\u1F0F\u0399"},
    {0x1F90, "\u1F28\u0399"},
    {0x1F91, "\u1F29\u0399"},
    {0x1F92, "\u1F2A\u0399"},
    {0x1F93, "\u1F2B\u0399"},
    {0x1F94, "\u1F2C\u0399"},
    {0x1F95, "\u1F2D\u0399"},
    {0x1F96, "\u1F2E\u0399"},
    {0x1F97, "\u1F2F\u0399"},
    {0x1F98, "\u1F28\u0399"},
    {0x1F99, "\u1F29\u0399"},
    {0x1F9A, "\u1F2A\u0399"},
    {0x1F9B, "\u1F2B\u0399"},
    {0x1F9C, "\u1F2C\u0399"},
    {0x1F9D, "\u1F2D\u0399"},
    {0x1F9E, "\u1F2E\u0399"},
    {0x1F9F, "\u1F2F\u0399"},
    {0x1FA0, "\u1F68\u0399"},
    {0x1FA1, "\u1F69\u0399"},
    {0x1FA2, "\u1F6A\u0399"},
    {0x1FA3, "\u1F6B\u0399"},
    {0x1FA4, "\u1F6C\u0399"},
    {0x1FA5, "\u1F6D\u0399"},
    {0x1FA6, "\u1F6E\u0399"},
    {0x1FA7, "\u1F6F\u0399"},
    {0x1FA8, "\u1F68\u0399"},
    {0x1FA9, "\u1F69\u0399"},
    {0x1FAA, "\u1F6A\u0399"},
    {0x1FAB, "\u1F6B\u0399"},
    {0x1FAC, "\u1F6C\u0399"},
    {0x1FAD, "\u1F6D\u0399"},
    {0x1FAE, "\u1F6E\u0399"},
    {0x1FAF, "\u1F6F\u0399"},
    {0x1FB2, "\u1FBA\u0399"},
    {0x1FB3, "\u0391\u0399"},
    {0x1FB4, "\u0386\u0399"},
    {0x1FB6, "\u0391\u0342"},
    {0x1FB7, "\u0391\u0342\u0399"},
    {0x1FBC, "\u0391\u0399"},
    {0x1FC2, "\u1FCA\u0399"},
    {0x1FC3, "\u0397\u0399"},
    {0x1FC4, "\u0389\u0399"},
    {0x1FC6, "\u0397\u0342"},
    {0x1FC7, "\u0397\u0342\u0399"},
    {0x1FCC, "\u0397\u0399"},
    {0x1FD2, "\u0399\u0308\u0300"},
    {0x1FD3, "\u0399\u0308\u0301"},
    {0x1FD6, "\u0399\u0342"},
    {0x1FD7, "\u0399\u0308\u0342"},
    {0x1FE2, "\u03A5\u0308\u0300"},
    {0x1FE3, "\u03A5\u0308\u0301"},
    {0x1FE4, "\u03A1\u0313"},
    {0x1FE6, "\u03A5\u0342"},
    {0x1FE7, "\u03A5\u0308\u0342"},
    {0x1FF2, "\u1FFA\u0399"},
    {0x1FF3, "\u03A9\u0399"},
    {0x1FF4, "\u038F\u0399"},
    {0x1FF6, "\u03A9\u0342"},
    {0x1FF7, "\u03A9\u0342\u0399"},
    {0x1FFC, "\u03A9\u0399"},
    {0xFB00, "FF"},
    {0xFB01, "FI"},
    {0xFB02, "FL"},
    {0xFB03, "FFI"},
    {0xFB04, "FFL"},
    {0xFB05, "ST"},
    {0xFB06, "ST"},
    {0xFB13, "\u0544\u0546"},
    {0xFB14, "\u0544\u0535"},
    {0xFB15, "\u0544\u053B"},
    {0xFB16, "\u054E\u0546"},
    {0xFB17, "\u0544\u053D"},
}};

/// The letters Unicode calls cased.
constexpr std::array kCased{UTF8PROC_CATEGORY_LU, UTF8PROC_CATEGORY_LL, UTF8PROC_CATEGORY_LT};

/// What Unicode calls case-ignorable, which a word's end looks past: marks, format characters
/// and modifiers. Unicode also counts a few punctuation marks, such as the apostrophe, which a
/// player's name rarely puts beside a sigma.
constexpr std::array kCaseIgnorable{UTF8PROC_CATEGORY_MN, UTF8PROC_CATEGORY_ME,
                                    UTF8PROC_CATEGORY_CF, UTF8PROC_CATEGORY_LM,
                                    UTF8PROC_CATEGORY_SK};

/// One character of UTF-8 text.
struct Character {
  /// Its code point, or -1 for a byte that isn't UTF-8.
  utf8proc_int32_t code = -1;
  /// Where its bytes start in the text.
  std::size_t at = 0;
  /// How many bytes it has.
  std::size_t size = 0;
};

/**
 * @brief Splits text into its characters.
 * @param text The text, UTF-8. A byte that isn't UTF-8 is a character of its own.
 * @return Its characters, in order.
 */
std::vector<Character> characters(std::string_view text) {
  std::vector<Character> found;
  for (std::size_t at = 0; at < text.size();) {
    const std::string_view rest = text.substr(at);
    utf8proc_int32_t code = -1;
    const utf8proc_ssize_t read = utf8proc_iterate(
        // NOLINTNEXTLINE(cppcoreguidelines-pro-type-reinterpret-cast): utf8proc reads bytes.
        reinterpret_cast<const utf8proc_uint8_t*>(rest.data()),
        static_cast<utf8proc_ssize_t>(rest.size()), &code);
    const std::size_t size = read > 0 ? static_cast<std::size_t>(read) : 1;
    found.push_back({.code = code, .at = at, .size = size});
    at += size;
  }
  return found;
}

/**
 * @brief Whether a character is in one of some Unicode categories.
 * @param character The character.
 * @param categories The categories.
 * @return True when it is.
 */
template <std::size_t N>
bool in_categories(const Character& character,
                   const std::array<utf8proc_category_t, N>& categories) {
  return std::ranges::find(categories, utf8proc_category(character.code)) != categories.end();
}

/**
 * @brief Whether a cased letter comes first among some characters, past case-ignorable ones.
 * @param first The first character, forwards or backwards.
 * @param last Where they end.
 * @return True when one does.
 */
template <typename Iterator>
bool cased_letter_next(Iterator first, Iterator last) {
  const auto found = std::find_if_not(first, last, [](const Character& character) {
    return in_categories(character, kCaseIgnorable);
  });
  return found != last && in_categories(*found, kCased);
}

/**
 * @brief Whether a capital sigma ends a word, as Unicode's Final_Sigma condition says: a cased
 * letter comes before it, and none after it.
 * @param text The text's characters.
 * @param at Where the sigma is.
 * @return True when it does.
 */
bool ends_word(const std::vector<Character>& text, std::size_t at) {
  const auto before = std::next(text.rbegin(), static_cast<std::ptrdiff_t>(text.size() - at));
  const auto after = std::next(text.begin(), static_cast<std::ptrdiff_t>(at + 1));
  return cased_letter_next(before, text.rend()) && !cased_letter_next(after, text.end());
}

/**
 * @brief Appends a character as UTF-8.
 * @param text Where to append it.
 * @param code Its code point.
 */
void append(std::string& text, utf8proc_int32_t code) {
  std::array<char, 4> bytes{};
  const utf8proc_ssize_t size =
      // NOLINTNEXTLINE(cppcoreguidelines-pro-type-reinterpret-cast): utf8proc writes bytes.
      utf8proc_encode_char(code, reinterpret_cast<utf8proc_uint8_t*>(bytes.data()));
  text.append(bytes.data(), static_cast<std::size_t>(size));
}

}  // namespace

std::string_view js_trim(std::string_view text) {
  const std::vector<Character> found = characters(text);
  const auto kept = [](const Character& character) {
    return std::ranges::find(kJsWhitespace, character.code) == kJsWhitespace.end();
  };
  const auto first = std::ranges::find_if(found, kept);
  if (first == found.end()) {
    return {};
  }
  const auto last = std::ranges::find_if(found | std::views::reverse, kept);
  return text.substr(first->at, last->at + last->size - first->at);
}

std::string js_to_lower_case(std::string_view text) {
  const std::vector<Character> found = characters(text);
  std::string lower;
  lower.reserve(text.size());
  for (std::size_t at = 0; at < found.size(); ++at) {
    const utf8proc_int32_t code = found[at].code;
    if (code < 0) {
      lower += text.substr(found[at].at, found[at].size);
    } else if (code == kCapitalIWithDot) {
      lower += "i\u0307";
    } else if (code == kCapitalSigma && ends_word(found, at)) {
      append(lower, kFinalSigma);
    } else {
      append(lower, utf8proc_tolower(code));
    }
  }
  return lower;
}

std::string js_to_upper_case(std::string_view text) {
  std::string upper;
  upper.reserve(text.size());
  for (const Character& character : characters(text)) {
    const auto* special =
        std::ranges::lower_bound(kSpecialUpper, character.code, {}, &SpecialUpper::code);
    if (character.code < 0) {
      upper += text.substr(character.at, character.size);
    } else if (special != kSpecialUpper.end() && special->code == character.code) {
      upper += special->upper;
    } else {
      append(upper, utf8proc_toupper(character.code));
    }
  }
  return upper;
}

std::string js_first_to_upper_case(std::string_view text) {
  const std::vector<Character> found = characters(text);
  return found.empty() ? std::string()
                       : js_to_upper_case(text.substr(found.front().at, found.front().size));
}

std::size_t js_length(std::string_view text) {
  std::size_t length = 0;
  for (const char c : text) {
    const auto byte = static_cast<unsigned char>(c);
    if ((byte & 0xC0U) != 0x80U) {
      ++length;
    }
    if (byte >= 0xF0U) {
      ++length;
    }
  }
  return length;
}

}  // namespace lancade
