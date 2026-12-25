#include "shared/utils/lan-address.hpp"

#include <array>
#include <charconv>
#include <cstddef>
#include <memory>
#include <optional>
#include <string_view>
#include <system_error>

namespace lancade {
namespace {

/// An IPv4-mapped IPv6 address starts with this.
constexpr std::string_view kMappedPrefix = "::ffff:";

/**
 * @brief Reads the digits a part starts with, as JavaScript's `parseInt` does.
 * @param part The part.
 * @return The number, or nullopt when it doesn't start with one.
 */
std::optional<int> leading_number(std::string_view part) {
  int value = 0;
  const auto result =
      std::from_chars(std::to_address(part.begin()), std::to_address(part.end()), value);
  if (result.ec != std::errc{}) {
    return std::nullopt;
  }
  return value;
}

}  // namespace

std::optional<Octets> dotted_quad(std::string_view text) {
  Octets parts;
  for (std::size_t index = 0; index < parts.size(); ++index) {
    const std::size_t dot = text.find('.');
    if ((dot == std::string_view::npos) != (index == parts.size() - 1)) {
      return std::nullopt;
    }
    parts.at(index) = leading_number(text.substr(0, dot));
    text.remove_prefix(dot == std::string_view::npos ? text.size() : dot + 1);
  }
  return parts;
}

std::string_view unmapped(std::string_view address) {
  if (address.starts_with(kMappedPrefix)) {
    address.remove_prefix(kMappedPrefix.size());
  }
  return address;
}

bool is_lan_address(std::string_view address) {
  address = unmapped(address);
  if (address == "127.0.0.1" || address == "::1") {
    return true;
  }
  if (address.starts_with("fd") || address.starts_with("fc") || address.starts_with("fe80:")) {
    return true;
  }
  const auto parts = dotted_quad(address);
  if (!parts) {
    return false;
  }
  const auto first = (*parts)[0];
  const auto second = (*parts)[1];
  return first == 10 || (first == 192 && second == 168) ||
         (first == 172 && second >= 16 && second <= 31) ||
         (first == 192 && second == 0 && (*parts)[2] == 2);
}

}  // namespace lancade
