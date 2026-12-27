// Typed structs becoming the JSON objects the server sends.
#pragma once

#include <cstdint>
#include <initializer_list>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace lancade {

/// The largest whole number JavaScript holds exactly, as `Number.MAX_SAFE_INTEGER`.
inline constexpr std::int64_t kMaxSafeInteger = (std::int64_t{1} << 53) - 1;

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
 * @brief A key's value, as JavaScript's `object.key` reads a parsed body: nothing when the value
 * isn't an object or lacks the key.
 * @param object The value, such as a request's body.
 * @param key The key.
 * @return The key's value, or null for `undefined`.
 */
[[nodiscard]] const nlohmann::ordered_json* json_field(const nlohmann::ordered_json& object,
                                                       std::string_view key);

/**
 * @brief A key's value when it is text, as a route reads `typeof body.key === 'string'`.
 * @param object The value, such as a request's body.
 * @param key The key.
 * @return The text, or nullopt when the value isn't an object, lacks the key, or the key's value
 * isn't text.
 */
[[nodiscard]] std::optional<std::string> json_text(const nlohmann::ordered_json& object,
                                                   std::string_view key);

/**
 * @brief Reads a number from a body's value as JavaScript's `parseInt(value, 10)` does: a
 * number's whole part, or the digits text starts with, after any whitespace and a sign.
 * @param value The value, or null for `undefined`.
 * @return The number, or NaN for anything else, such as text starting with no digit.
 */
[[nodiscard]] double parse_int(const nlohmann::ordered_json* value);

/**
 * @brief A setting's value when it is a whole number in range, as JavaScript's `Number.isInteger`
 * and a range check see it.
 * @param value The value sent.
 * @param min The least it may be.
 * @param max The most it may be.
 * @return It, or nullopt for anything else, such as text or a fraction.
 */
[[nodiscard]] std::optional<int> whole_number_in(const nlohmann::ordered_json& value, int min,
                                                 int max);

/**
 * @brief Reads a JSON array of text, such as a word list or the categories.
 * @param json The JSON.
 * @return The text, in order.
 * @throws nlohmann::ordered_json::exception When it isn't a JSON array of text.
 */
[[nodiscard]] std::vector<std::string> parse_text_list(std::string_view json);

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
