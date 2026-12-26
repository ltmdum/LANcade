// Scoring a 5 Letter Word guess against the secret word.
#pragma once

#include <string_view>

#include "shared/types.hpp"

namespace lancade {

/**
 * @brief Scores a guess against the secret word: each letter in its place is correct, then each
 * other letter is present while the secret word still holds that letter unmatched, else absent.
 * @param guess The guess: 5 letters, uppercase, from the word list.
 * @param target The secret word: 5 letters, uppercase.
 * @return Each letter's status, and how many are correct and present.
 */
[[nodiscard]] GuessResult evaluate_guess(std::string_view guess, std::string_view target);

}  // namespace lancade
