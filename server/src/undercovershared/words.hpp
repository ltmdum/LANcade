// The secret words the Undercover games draw, none twice in a session until every word has been.
#pragma once

#include <string>
#include <vector>

#include "shared/utils/random.hpp"

namespace lancade {

/**
 * @brief Picks a word at random from those not used yet this session. Once every word has been
 * used, the used words are forgotten and the pick is from them all.
 * @param words The words to pick from.
 * @param used_words The words used this session; the caller remembers the word picked.
 * @param random Where the random number comes from.
 * @return The word.
 */
[[nodiscard]] std::string select_random_word(const std::vector<std::string>& words,
                                             std::vector<std::string>& used_words, Random& random);

}  // namespace lancade
