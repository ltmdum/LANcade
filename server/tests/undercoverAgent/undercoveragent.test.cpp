// Undercover Agent, where the API suite can't reach a case.
#include "undercoverAgent/undercoveragent.hpp"

#include <catch2/catch_test_macros.hpp>

#include "plugins/fake-game.hpp"

namespace lancade {
namespace {

using testing::FakeGameContext;

TEST_CASE("Undercover Agent has no podium before anyone has won") {
  FakeGameContext fake;
  const UndercoverAgentGame game(fake.context());

  CHECK_FALSE(game.get_olympics_result().has_value());
}

}  // namespace
}  // namespace lancade
