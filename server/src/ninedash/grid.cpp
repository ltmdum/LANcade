#include "ninedash/grid.hpp"

#include <algorithm>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "shared/utils/normalize-word.hpp"
#include "shared/utils/random.hpp"
#include "undercovershared/random.hpp"

namespace lancade {
namespace {

/// How many times tiles that spell the word in order are shuffled again.
constexpr int kMaxReshuffles = 10;

}  // namespace

Grid generate_grid(std::string_view word, Random& random) {
  Grid grid{.word = uppercase_word(word), .letters = {}};
  std::vector<char> letters =
      shuffle(std::vector<char>(grid.word.begin(), grid.word.end()), random);
  for (int attempts = 0; std::ranges::equal(letters, grid.word) && attempts < kMaxReshuffles;
       ++attempts) {
    letters = shuffle(std::move(letters), random);
  }
  for (const char letter : letters) {
    grid.letters.emplace_back(1, letter);
  }
  return grid;
}

}  // namespace lancade
