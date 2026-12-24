// Checking the text people send before it reaches a game: names, words and categories.
#pragma once

#include <nlohmann/json.hpp>
#include <string>

namespace lancade {

/// The outcome of checking a piece of text: the text without its outer spaces, or why not.
struct ValidationResult {
  bool ok = true;
  /// The trimmed text; set when `ok`.
  std::string value;
  /// Why not, such as `name_empty` or `input_too_long`; set when not `ok`.
  std::string reason;
};

/**
 * @brief Checks a player's name: text of 1 to 20 characters once trimmed.
 * @param name The name as sent; `null` when missing.
 * @return The trimmed name, or `name_invalid_type`, `name_empty` or `input_too_long`.
 */
[[nodiscard]] ValidationResult validate_player_name(const nlohmann::ordered_json& name);

/**
 * @brief Checks a word: text of 1 to 100 characters once trimmed.
 * @param word The word as sent.
 * @return The trimmed word, or `word_invalid_type`, `word_empty` or `input_too_long`.
 */
[[nodiscard]] ValidationResult validate_word(const nlohmann::ordered_json& word);

/**
 * @brief Checks a custom category: text of 1 to 50 characters once trimmed.
 * @param category The category as sent.
 * @return The trimmed category, or `category_invalid_type`, `category_empty` or
 * `input_too_long`.
 */
[[nodiscard]] ValidationResult validate_category(const nlohmann::ordered_json& category);

}  // namespace lancade
