// Splitting and trimming the text of paths, queries and headers.
#pragma once

#include <string_view>
#include <vector>

namespace lancade::http {

/// The whitespace JavaScript's `trim` drops, within ASCII.
inline constexpr std::string_view kWhitespace = " \t\n\v\f\r";

/**
 * @brief Splits text at each delimiter, as JavaScript's `split` does: empty parts are kept, and
 * empty text is one empty part.
 * @param text The text.
 * @param delimiter Where to split it.
 * @return The parts, which point into `text`.
 */
[[nodiscard]] std::vector<std::string_view> split(std::string_view text, char delimiter);

/**
 * @brief Drops some characters from both ends of text.
 * @param text The text.
 * @param characters Which ones: spaces and tabs unless given.
 * @return What is left, which points into `text`.
 */
[[nodiscard]] std::string_view trim(std::string_view text, std::string_view characters = " \t");

}  // namespace lancade::http
