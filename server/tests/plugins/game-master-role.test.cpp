// Who holds the Game Master role.
#include "plugins/game-master-role.hpp"

#include <catch2/catch_test_macros.hpp>

namespace lancade {
namespace {

TEST_CASE("Before a Game Master connects, players may take over only if the first one may") {
  const GameMasterRole first_player("MASTER01", true);
  const GameMasterRole hosted("MASTER01", false);

  CHECK(first_player.state(true).available);
  CHECK(!first_player.state(false).available);
  CHECK(!hosted.state(true).available);
  CHECK(hosted.state(true).no_game_master_yet);
}

}  // namespace
}  // namespace lancade
