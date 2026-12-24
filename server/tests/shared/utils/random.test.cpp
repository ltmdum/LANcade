// Where games get their random numbers.
#include "shared/utils/random.hpp"

#include <catch2/catch_test_macros.hpp>
#include <vector>

namespace lancade {
namespace {

TEST_CASE("The real random source gives numbers from 0 up to 1, seeded apart each time") {
  constexpr int kDraws = 1000;
  RealRandom first;
  RealRandom second;
  std::vector<double> firsts;
  std::vector<double> seconds;

  for (int i = 0; i < kDraws; ++i) {
    firsts.push_back(first.next());
    seconds.push_back(second.next());
  }

  for (const double number : firsts) {
    REQUIRE(number >= 0);
    REQUIRE(number < 1);
  }
  CHECK(firsts != seconds);
}

}  // namespace
}  // namespace lancade
