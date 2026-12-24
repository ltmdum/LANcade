// Typed structs becoming the JSON objects the server sends.
#pragma once

#include <initializer_list>
#include <nlohmann/json.hpp>
#include <optional>
#include <string_view>
#include <utility>

namespace lancade {

/// One value of a JSON object being built: any value nlohmann converts, or an optional that is
/// left out when empty, as Node leaves out a key whose value is `undefined`. Its constructors
/// are implicit, so `json_object` takes plain `{key, value}` braces.
class JsonField {
 public:
  /**
   * @brief A value, converted by its `to_json`.
   * @param value The value.
   */
  template <typename T>
  JsonField(const T& value) : value_(nlohmann::ordered_json(value)) {}

  /**
   * @brief An optional key's value.
   * @param value The value, or nullopt to leave the key out.
   */
  template <typename T>
  JsonField(const std::optional<T>& value)
      : value_(value ? std::optional(nlohmann::ordered_json(*value)) : std::nullopt) {}

  /**
   * @brief The value to write.
   * @return It, or nullopt to leave the key out.
   */
  [[nodiscard]] const std::optional<nlohmann::ordered_json>& value() const;

 private:
  std::optional<nlohmann::ordered_json> value_;
};

/**
 * @brief Builds a JSON object from a typed struct's fields, as a `to_json` does. An empty
 * `std::optional` (TypeScript's `key?: T`) is left out; wrap it in `nullable` for `T | null`.
 * @param fields Each key and its value, in the order the TypeScript type gives them.
 * @return The object, with its keys in that order.
 */
[[nodiscard]] nlohmann::ordered_json json_object(
    std::initializer_list<std::pair<std::string_view, JsonField>> fields);

/**
 * @brief A value that is written as `null` when empty: TypeScript's `T | null`.
 * @param value The value.
 * @return Its JSON, or `null`.
 */
template <typename T>
[[nodiscard]] nlohmann::ordered_json nullable(const std::optional<T>& value) {
  return value ? nlohmann::ordered_json(*value) : nlohmann::ordered_json(nullptr);
}

}  // namespace lancade
