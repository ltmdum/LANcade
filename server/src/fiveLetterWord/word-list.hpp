// The word lists 5 Letter Word reads: the guesses it allows and the secret words it picks.
#pragma once

#include <cstddef>
#include <string>
#include <vector>

#include "shared/utils/word-list.hpp"

namespace lancade {

/// How many letters every guess and secret word has.
inline constexpr std::size_t kWordLength = 5;

/**
 * @brief Every word a guess may be: `words-5.json`.
 * @param lists The server's word lists.
 * @return The words, uppercase. They last as long as the lists.
 */
[[nodiscard]] const std::vector<std::string>& load_valid_guesses(WordLists& lists);

/**
 * @brief The common words a secret word is picked from, so none is obscure:
 * `answer-words-5.json`.
 * @param lists The server's word lists.
 * @return The words, uppercase. They last as long as the lists.
 */
[[nodiscard]] const std::vector<std::string>& load_answer_words(WordLists& lists);

}  // namespace lancade
