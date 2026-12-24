// How alike two words are, by Damerau-Levenshtein distance: Mind Match's test of whether a word
// may be claimed as a match.
#pragma once

#include <cstddef>
#include <string_view>

namespace lancade {

/**
 * @brief The fewest edits that turn one word into the other: inserting, deleting or changing
 * a character, or swapping two neighbours. Characters are UTF-16 code units, as JavaScript
 * counts them.
 * @param a A word, UTF-8.
 * @param b Another word, UTF-8.
 * @return The edit distance.
 */
[[nodiscard]] std::size_t damerau_levenshtein_distance(std::string_view a, std::string_view b);

/**
 * @brief How alike two words are: 1 less their edit distance over the longer one's length.
 * @param word1 A word, normalized.
 * @param word2 Another word, normalized.
 * @return From 0 (nothing alike) to 1 (the same).
 */
[[nodiscard]] double calculate_similarity(std::string_view word1, std::string_view word2);

}  // namespace lancade
