#include "shared/utils/input-validation.hpp"

#include <cstddef>
#include <nlohmann/json.hpp>
#include <string>
#include <string_view>

#include "http/text.hpp"
#include "shared/constants.hpp"

namespace lancade {
namespace {

/// The longest word a player may send.
constexpr std::size_t kMaxWordLength = 100;

/// The longest custom category the Game Master may add.
constexpr std::size_t kMaxCategoryLength = 50;

/**
 * @brief How long JavaScript says UTF-8 text is: its UTF-16 code units, so a character outside
 * the Basic Multilingual Plane, such as an emoji, counts twice.
 * @param text The text, valid UTF-8.
 * @return Its length.
 */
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

/**
 * @brief Checks that a value is text, not empty once trimmed, and within a length.
 * @param input The value.
 * @param max_length The most characters it may have once trimmed.
 * @param field What it is, for the reasons: `name`, `word` or `category`.
 * @return The trimmed text, or why not.
 */
ValidationResult validate_string(const nlohmann::ordered_json& input, std::size_t max_length,
                                 const std::string& field) {
  if (!input.is_string()) {
    return {.ok = false, .value = {}, .reason = field + "_invalid_type"};
  }
  const std::string trimmed(http::trim(input.get_ref<const std::string&>(), http::kWhitespace));
  if (trimmed.empty()) {
    return {.ok = false, .value = {}, .reason = field + "_empty"};
  }
  if (js_length(trimmed) > max_length) {
    return {.ok = false, .value = {}, .reason = "input_too_long"};
  }
  return {.ok = true, .value = trimmed, .reason = {}};
}

}  // namespace

ValidationResult validate_player_name(const nlohmann::ordered_json& name) {
  return validate_string(name, kMaxPlayerNameLength, "name");
}

ValidationResult validate_word(const nlohmann::ordered_json& word) {
  return validate_string(word, kMaxWordLength, "word");
}

ValidationResult validate_category(const nlohmann::ordered_json& category) {
  return validate_string(category, kMaxCategoryLength, "category");
}

}  // namespace lancade
