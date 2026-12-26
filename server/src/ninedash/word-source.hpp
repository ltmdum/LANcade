// The words Nine Dash deals its grids from.
#pragma once

#include <string>
#include <vector>

#include "shared/utils/word-list.hpp"

namespace lancade {

/**
 * @brief `loadNineLetterWords`: the common nine-letter words a round's source word is picked
 * from, so none is obscure: `answer-words-9.json`.
 * @param lists The server's word lists.
 * @return The words, uppercase. They last as long as the lists.
 */
[[nodiscard]] const std::vector<std::string>& load_nine_letter_words(WordLists& lists);

}  // namespace lancade
