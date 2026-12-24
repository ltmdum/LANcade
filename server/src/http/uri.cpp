#include "http/uri.hpp"

#include <cstddef>
#include <cstdint>
#include <optional>
#include <string>
#include <string_view>

namespace lancade::http {
namespace {

/**
 * @brief The value of one hex digit.
 * @param digit The digit.
 * @return Its value, or nullopt for any other character.
 */
std::optional<std::uint8_t> hex_digit(char digit) {
  if (digit >= '0' && digit <= '9') {
    return static_cast<std::uint8_t>(digit - '0');
  }
  if (digit >= 'a' && digit <= 'f') {
    return static_cast<std::uint8_t>(digit - 'a' + 10);
  }
  if (digit >= 'A' && digit <= 'F') {
    return static_cast<std::uint8_t>(digit - 'A' + 10);
  }
  return std::nullopt;
}

/**
 * @brief The byte a `%XX` escape stands for.
 * @param text The text.
 * @param at Where the escape should start.
 * @return The byte, or nullopt when no whole escape starts there.
 */
std::optional<std::uint8_t> escaped_byte(std::string_view text, std::size_t at) {
  if (at + 2 >= text.size() || text[at] != '%') {
    return std::nullopt;
  }
  const auto high = hex_digit(text[at + 1]);
  const auto low = hex_digit(text[at + 2]);
  if (!high || !low) {
    return std::nullopt;
  }
  return static_cast<std::uint8_t>((*high << 4U) | *low);
}

/**
 * @brief How many continuation bytes follow a UTF-8 lead byte.
 * @param lead The lead byte.
 * @return 0 to 3, or nullopt when no character starts with it.
 */
std::optional<int> continuations(std::uint8_t lead) {
  if (lead < 0x80) {
    return 0;
  }
  if (lead >= 0xC0 && lead < 0xE0) {
    return 1;
  }
  if (lead >= 0xE0 && lead < 0xF0) {
    return 2;
  }
  if (lead >= 0xF0 && lead < 0xF8) {
    return 3;
  }
  return std::nullopt;
}

/**
 * @brief Whether a decoded character is one UTF-8 allows: in its shortest form, not a
 * surrogate, and no higher than U+10FFFF.
 * @param code_point The character.
 * @param extra How many continuation bytes encoded it.
 * @return True when it is allowed.
 */
bool allowed(std::uint32_t code_point, int extra) {
  switch (extra) {
    case 1:
      return code_point >= 0x80;
    case 2:
      return code_point >= 0x800 && (code_point < 0xD800 || code_point > 0xDFFF);
    default:
      return code_point >= 0x10000 && code_point <= 0x10FFFF;
  }
}

}  // namespace

std::optional<std::string> decode_component(std::string_view text) {
  std::string decoded;
  for (std::size_t at = 0; at < text.size();) {
    if (text[at] != '%') {
      decoded += text[at++];
      continue;
    }
    const auto lead = escaped_byte(text, at);
    if (!lead) {
      return std::nullopt;
    }
    const auto extra = continuations(*lead);
    if (!extra) {
      return std::nullopt;
    }
    // The lead byte's own bits: 110xxxxx, 1110xxxx or 11110xxx.
    std::uint32_t code_point = *lead & (0x3FU >> static_cast<unsigned>(*extra));
    decoded += static_cast<char>(*lead);
    at += 3;
    for (int index = 0; index < *extra; ++index, at += 3) {
      const auto next = escaped_byte(text, at);
      if (!next || (*next & 0xC0U) != 0x80U) {
        return std::nullopt;
      }
      code_point = (code_point << 6U) | (*next & 0x3FU);
      decoded += static_cast<char>(*next);
    }
    if (*extra > 0 && !allowed(code_point, *extra)) {
      return std::nullopt;
    }
  }
  return decoded;
}

std::string encode_component(std::string_view text) {
  constexpr std::string_view kKept = "-_.!~*'()";
  constexpr std::string_view kHex = "0123456789ABCDEF";
  std::string encoded;
  for (const char character : text) {
    const auto byte = static_cast<std::uint8_t>(character);
    if ((character >= 'A' && character <= 'Z') || (character >= 'a' && character <= 'z') ||
        (character >= '0' && character <= '9') || kKept.find(character) != std::string_view::npos) {
      encoded += character;
    } else {
      encoded += '%';
      encoded += kHex[byte >> 4U];
      encoded += kHex[byte & 0xFU];
    }
  }
  return encoded;
}

}  // namespace lancade::http
