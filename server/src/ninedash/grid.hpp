// Nine Dash's grid: a nine-letter word's letters, jumbled into the tiles players spell words from.
#pragma once

#include <cstddef>
#include <string>
#include <string_view>
#include <vector>

#include "shared/utils/random.hpp"

namespace lancade {

/// `Grid`: a Nine Dash grid, its source word and the word's letters jumbled into tiles.
struct Grid {
  /// The nine-letter word the tiles are drawn from, uppercase.
  std::string word;
  /// The word's letters, a tile each, jumbled: row by row in a 3x3 layout.
  std::vector<std::string> letters;
};

/// `GRID_SIZE`: how many letter tiles a grid has, in a 3x3 layout.
inline constexpr std::size_t kGridSize = 9;

/**
 * @brief `generateGrid`: jumbles a word's letters into tiles. A shuffle that leaves them spelling
 * the word in order is shuffled again, ten times at most.
 * @param word The source word, in any case. Node's default, a random word, is left out: the game
 * always gives one.
 * @param random Where the shuffles' random numbers come from.
 * @return The grid.
 */
[[nodiscard]] Grid generate_grid(std::string_view word, Random& random);

}  // namespace lancade
