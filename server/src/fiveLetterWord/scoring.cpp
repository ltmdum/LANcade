#include "fiveLetterWord/scoring.hpp"

#include <algorithm>
#include <array>
#include <cstddef>
#include <string_view>
#include <vector>

#include "fiveLetterWord/word-list.hpp"
#include "shared/types.hpp"

namespace lancade {

GuessResult evaluate_guess(std::string_view guess, std::string_view target) {
  GuessResult result{.letters = std::vector(kWordLength, LetterStatus::absent),
                     .correct_count = 0,
                     .present_count = 0};
  std::array<bool, kWordLength> target_used{};
  for (std::size_t i = 0; i < kWordLength; ++i) {
    if (guess[i] == target[i]) {
      result.letters[i] = LetterStatus::correct;
      target_used.at(i) = true;
    }
  }
  for (std::size_t i = 0; i < kWordLength; ++i) {
    if (result.letters[i] == LetterStatus::correct) {
      continue;
    }
    for (std::size_t j = 0; j < kWordLength; ++j) {
      if (!target_used.at(j) && guess[i] == target[j]) {
        result.letters[i] = LetterStatus::present;
        target_used.at(j) = true;
        break;
      }
    }
  }
  result.correct_count =
      static_cast<int>(std::ranges::count(result.letters, LetterStatus::correct));
  result.present_count =
      static_cast<int>(std::ranges::count(result.letters, LetterStatus::present));
  return result;
}

}  // namespace lancade
