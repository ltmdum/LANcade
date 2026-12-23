#include "http/fields.hpp"

#include <algorithm>
#include <optional>
#include <string_view>

namespace lancade::http {
namespace {

/**
 * @brief An ASCII letter in lower case; any other character as it is.
 * @param character The character.
 * @return It in lower case.
 */
char lower(char character) {
  return character >= 'A' && character <= 'Z' ? static_cast<char>(character - 'A' + 'a')
                                              : character;
}

}  // namespace

bool same_name(std::string_view left, std::string_view right) {
  return std::ranges::equal(left, right, [](char a, char b) { return lower(a) == lower(b); });
}

std::optional<std::string_view> find_field(const Fields& fields, std::string_view name) {
  const auto found = std::ranges::find_if(
      fields, [name](const auto& field) { return same_name(field.first, name); });
  if (found == fields.end()) {
    return std::nullopt;
  }
  return found->second;
}

}  // namespace lancade::http
