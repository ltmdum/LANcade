// Normalizing a word for comparison.
#pragma once

#include <string>
#include <string_view>

namespace lancade {

/**
 * @brief A word as games compare it: trimmed and lowercased. Within ASCII, as JavaScript's
 * `trim` and `toLowerCase` are; other characters stay as they are.
 * @param word The word as given.
 * @return It, normalized.
 */
[[nodiscard]] std::string normalize_word(std::string_view word);

/**
 * @brief A word trimmed and uppercased, within ASCII, as JavaScript's `trim` and `toUpperCase`
 * are; other characters stay as they are.
 * @param word The word as given.
 * @return It, trimmed and uppercased.
 */
[[nodiscard]] std::string uppercase_word(std::string_view word);

}  // namespace lancade
