#include "shared/utils/json-object.hpp"

#include <cmath>
#include <initializer_list>
#include <limits>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "shared/utils/js-string.hpp"

namespace lancade {
namespace {

/**
 * @brief Reads the digits text starts with, as JavaScript's `parseInt(text, 10)` does: after
 * any whitespace and a sign.
 * @param text The text.
 * @return The number, or NaN when no digit comes first.
 */
double parse_int_text(std::string_view text) {
  text = js_trim(text);
  const bool negative = text.starts_with('-');
  if (negative || text.starts_with('+')) {
    text.remove_prefix(1);
  }
  double value = std::numeric_limits<double>::quiet_NaN();
  for (const char digit : text) {
    if (digit < '0' || digit > '9') {
      break;
    }
    value = (std::isnan(value) ? 0 : value * 10) + (digit - '0');
  }
  return negative ? -value : value;
}

}  // namespace

const std::optional<nlohmann::ordered_json>& JsonField::value() const { return value_; }

nlohmann::ordered_json json_object(
    std::initializer_list<std::pair<std::string_view, JsonField>> fields) {
  auto object = nlohmann::ordered_json::object();
  for (const auto& [key, field] : fields) {
    if (const auto& value = field.value()) {
      object[std::string(key)] = *value;
    }
  }
  return object;
}

const nlohmann::ordered_json* json_field(const nlohmann::ordered_json& object,
                                         std::string_view key) {
  if (!object.is_object()) {
    return nullptr;
  }
  const auto found = object.find(key);
  return found == object.end() ? nullptr : &*found;
}

std::optional<std::string> json_text(const nlohmann::ordered_json& object, std::string_view key) {
  const nlohmann::ordered_json* value = json_field(object, key);
  if (value == nullptr || !value->is_string()) {
    return std::nullopt;
  }
  return value->get<std::string>();
}

double parse_int(const nlohmann::ordered_json* value) {
  if (value != nullptr && value->is_number()) {
    return std::trunc(value->get<double>());
  }
  if (value != nullptr && value->is_string()) {
    return parse_int_text(value->get_ref<const std::string&>());
  }
  return std::numeric_limits<double>::quiet_NaN();
}

std::optional<int> whole_number_in(const nlohmann::ordered_json& value, int min, int max) {
  if (!value.is_number()) {
    return std::nullopt;
  }
  const auto number = value.get<double>();
  if (std::trunc(number) != number || number < min || number > max) {
    return std::nullopt;
  }
  return static_cast<int>(number);
}

std::vector<std::string> parse_text_list(std::string_view json) {
  return nlohmann::ordered_json::parse(json).get<std::vector<std::string>>();
}

}  // namespace lancade
