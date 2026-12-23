// Header lines and route parameters: names and values in the order they came.
#pragma once

#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace lancade::http {

/// Names and values, in order: a request's or response's headers, or a route's parameters.
using Fields = std::vector<std::pair<std::string, std::string>>;

/**
 * @brief Whether two names are the same, ignoring ASCII case, as header names are compared.
 * @param left One name.
 * @param right The other.
 * @return True when they match.
 */
[[nodiscard]] bool same_name(std::string_view left, std::string_view right);

/**
 * @brief The first value of a field, by case-insensitive name.
 * @param fields The fields.
 * @param name The name.
 * @return Its value, or nullopt when there is no such field.
 */
[[nodiscard]] std::optional<std::string_view> find_field(const Fields& fields,
                                                         std::string_view name);

}  // namespace lancade::http
