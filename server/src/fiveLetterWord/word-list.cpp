#include "fiveLetterWord/word-list.hpp"

#include <string>
#include <vector>

#include "shared/utils/word-list.hpp"

namespace lancade {

const std::vector<std::string>& load_valid_guesses(WordLists& lists) {
  return lists.words_of_length(kWordLength);
}

const std::vector<std::string>& load_answer_words(WordLists& lists) {
  return lists.answer_words_of_length(kWordLength);
}

}  // namespace lancade
