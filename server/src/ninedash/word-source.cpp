#include "ninedash/word-source.hpp"

#include <string>
#include <vector>

#include "ninedash/grid.hpp"
#include "shared/utils/word-list.hpp"

namespace lancade {

const std::vector<std::string>& load_nine_letter_words(WordLists& lists) {
  return lists.answer_words_of_length(kGridSize);
}

}  // namespace lancade
