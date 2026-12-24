// The games the server is built with.
#include "plugins/games.hpp"

#include <catch2/catch_test_macros.hpp>
#include <string>
#include <vector>

#include "plugins/config.hpp"
#include "plugins/games-config.hpp"

namespace lancade {
namespace {

TEST_CASE("The game list holds every game the repo's config names, in its order") {
  std::vector<std::string> listed;
  for (const auto& game : game_list()) {
    listed.push_back(game.id);
  }

  CHECK(listed == parse_games_config(kBuiltInGamesConfig));
}

}  // namespace
}  // namespace lancade
