// Nine Dash's grid: a nine-letter word's letters, jumbled into tiles.
#include "ninedash/grid.hpp"

#include <catch2/catch_test_macros.hpp>
#include <cstddef>
#include <string>
#include <vector>

#include "shared/utils/fake-random.hpp"

namespace lancade {
namespace {

/// What any random number below 1/9 shuffles NOTEBOOKS to: its first letter moves to the end.
const std::vector<std::string> kJumbled{"O", "T", "E", "B", "O", "O", "K", "S", "N"};

/**
 * @brief Random numbers that shuffle nine letters back into their order some number of times,
 * then jumble them as `kJumbled` is.
 * @param shuffles How many shuffles keep the order.
 * @return The numbers.
 */
std::vector<double> in_order_then_jumbled(std::size_t shuffles) {
  // A shuffle of nine letters draws eight numbers; just below 1, each leaves its letter in place.
  std::vector<double> numbers(shuffles * 8, 0.99);
  numbers.push_back(0);
  return numbers;
}

TEST_CASE("A Nine Dash grid's tiles are its word's letters, uppercased and jumbled") {
  testing::FakeRandom random({0});

  const Grid grid = generate_grid("notebooks", random);

  CHECK(grid.word == "NOTEBOOKS");
  CHECK(grid.letters == kJumbled);
}

TEST_CASE("A Nine Dash grid is shuffled again while its tiles spell the word, ten times at most") {
  testing::FakeRandom tenth_retry_jumbles(in_order_then_jumbled(10));
  testing::FakeRandom never_jumbled(in_order_then_jumbled(11));

  CHECK(generate_grid("NOTEBOOKS", tenth_retry_jumbles).letters == kJumbled);
  CHECK(generate_grid("NOTEBOOKS", never_jumbled).letters ==
        std::vector<std::string>{"N", "O", "T", "E", "B", "O", "O", "K", "S"});
}

}  // namespace
}  // namespace lancade
