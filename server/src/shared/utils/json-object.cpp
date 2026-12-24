#include "shared/utils/json-object.hpp"

#include <initializer_list>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <string_view>
#include <utility>

namespace lancade {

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

}  // namespace lancade
