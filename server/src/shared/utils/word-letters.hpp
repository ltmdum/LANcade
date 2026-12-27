// Whether a word can be spelled from letter tiles: Nine Dash's check of a guess against its
// nine letters.
#pragma once

#include <string>
#include <string_view>
#include <vector>

namespace lancade {

/**
 * @brief Whether a word can be spelled from letter tiles, each used at most once. Case and the
 * whitespace around the word and each tile don't count; anything but the letters A to Z in the
 * word makes it unspellable. Trimmed and uppercased as JavaScript's `trim` and `toUpperCase` do.
 * @param word The word.
 * @param tiles The tiles, a letter each.
 * @return True when the tiles spell it.
 */
[[nodiscard]] bool can_form_word_from_tiles(std::string_view word,
                                            const std::vector<std::string>& tiles);

}  // namespace lancade
