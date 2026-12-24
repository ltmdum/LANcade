// JavaScript's `trim` and `toLowerCase` on UTF-8 text, for what players type.
#pragma once

#include <string>
#include <string_view>

namespace lancade {

/**
 * @brief Drops whitespace from both ends of text, as JavaScript's `trim` does: its fixed set,
 * U+0009 to U+000D, U+0020, U+00A0, U+1680, U+2000 to U+200A, U+2028, U+2029, U+202F, U+205F,
 * U+3000 and U+FEFF.
 * @param text Some text, UTF-8.
 * @return What is left, which points into `text`.
 */
[[nodiscard]] std::string_view js_trim(std::string_view text);

/**
 * @brief Lowercases text as JavaScript's `toLowerCase` does: each character by Unicode's
 * mapping, İ as i and a combining dot above, and a capital sigma ending a word as ς.
 * @param text Some text, UTF-8. A byte that isn't UTF-8 is kept as it is.
 * @return It, lowercased.
 */
[[nodiscard]] std::string js_to_lower_case(std::string_view text);

}  // namespace lancade
