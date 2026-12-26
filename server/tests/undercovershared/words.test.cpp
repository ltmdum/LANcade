// The Undercover games' secret words.
#include "undercovershared/words.hpp"

#include <catch2/catch_test_macros.hpp>
#include <string>
#include <vector>

#include "shared/utils/fake-random.hpp"

namespace lancade {
namespace {

TEST_CASE("Once every secret word has been used, the list starts afresh") {
  testing::FakeRandom random({0.75});
  const std::vector<std::string> words{"apple", "pear"};
  std::vector<std::string> used{"pear", "apple"};

  CHECK(select_random_word(words, used, random) == "pear");
  CHECK(used.empty());
}

}  // namespace
}  // namespace lancade
