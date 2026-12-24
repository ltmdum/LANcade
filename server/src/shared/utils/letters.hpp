// Letters for games that deal them.
#pragma once

#include <string>

#include "shared/utils/random.hpp"

namespace lancade {

/**
 * @brief A letter from A to Z, each as likely: `randomLetter`.
 * @param random Where the random number comes from.
 * @return The letter, uppercase.
 */
[[nodiscard]] std::string random_letter(Random& random);

}  // namespace lancade
