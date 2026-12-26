// How a 5 Letter Word guess scores against the secret word.
#include "fiveLetterWord/scoring.hpp"

#include <catch2/catch_test_macros.hpp>
#include <vector>

#include "shared/types.hpp"

namespace lancade {
namespace {

constexpr LetterStatus kCorrect = LetterStatus::correct;
constexpr LetterStatus kPresent = LetterStatus::present;
constexpr LetterStatus kAbsent = LetterStatus::absent;

TEST_CASE("A 5 Letter Word guess marks each letter in place, elsewhere in the word, or not in it") {
  const GuessResult solved = evaluate_guess("APPLE", "APPLE");
  CHECK(solved.letters == std::vector{kCorrect, kCorrect, kCorrect, kCorrect, kCorrect});
  CHECK(solved.correct_count == 5);
  CHECK(solved.present_count == 0);

  const GuessResult mixed = evaluate_guess("WORLD", "WORDY");
  CHECK(mixed.letters == std::vector{kCorrect, kCorrect, kCorrect, kAbsent, kPresent});
  CHECK(mixed.correct_count == 3);
  CHECK(mixed.present_count == 1);
}

TEST_CASE(
    "A 5 Letter Word guess counts a letter only as often as the word holds it, in place first") {
  CHECK(evaluate_guess("SPEED", "ABIDE").letters ==
        std::vector{kAbsent, kAbsent, kPresent, kAbsent, kPresent});

  const GuessResult result = evaluate_guess("EERIE", "MERGE");
  CHECK(result.letters == std::vector{kAbsent, kCorrect, kCorrect, kAbsent, kCorrect});
  CHECK(result.correct_count == 3);
  CHECK(result.present_count == 0);
}

}  // namespace
}  // namespace lancade
