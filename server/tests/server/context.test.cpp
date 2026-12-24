// Everything a running server holds.
#include "server/context.hpp"

#include <algorithm>
#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <stdexcept>
#include <string>
#include <string_view>

#include "plugins/config.hpp"
#include "plugins/games-config.hpp"
#include "plugins/games.hpp"
#include "plugins/types.hpp"
#include "server/log.hpp"
#include "server/settings.hpp"
#include "temporary-folder.hpp"
#include "test-host/virtual-clock.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;

TEST_CASE("A server's context knows its config's games, and gives a game its clock and stores") {
  VirtualClock clock(kClockStart);
  ServerSettings settings;
  settings.key_length = 8;
  settings.client_grace = 1500ms;
  ServerContext context(settings, clock, [](LogLevel /*level*/, std::string_view /*message*/) {});
  int changes = 0;

  const GameContext game = context.game_context([&changes] { ++changes; });
  game.on_state_change();

  CHECK(context.registry().get_all_registered_ids() == parse_games_config(kBuiltInGamesConfig));
  CHECK(&game.clock() == &clock);
  CHECK(&game.player_store() == &context.player_store());
  CHECK(&game.session() == &context.session());
  CHECK(game.client_grace() == 1500ms);
  CHECK(changes == 1);
}

TEST_CASE("A server's context refuses a config naming only games this build doesn't have yet") {
  // LANcade#89 deletes the games not yet ported, and this case with them.
  const auto& games = game_list();
  const auto unported = std::ranges::find(games, nullptr, &GameDefinition::create);
  REQUIRE(unported != games.end());
  const testing::TemporaryFolder folder;
  folder.write("games.config.json", R"({"games":[{"id":")" + unported->id + R"("}]})");
  VirtualClock clock(kClockStart);
  ServerSettings settings;
  settings.games_config_path = folder.path() + "/games.config.json";

  CHECK_THROWS_AS(
      ServerContext(settings, clock, [](LogLevel /*level*/, std::string_view /*message*/) {}),
      std::runtime_error);
}

TEST_CASE("A server's games share its word lists, read from WORDS_DATA_DIR") {
  VirtualClock clock(kClockStart);
  ServerSettings settings;
  settings.key_length = 8;
  settings.words_data_dir = LANCADE_WORDS_DATA_DIR;
  ServerContext context(settings, clock, [](LogLevel /*level*/, std::string_view /*message*/) {});

  const GameContext game = context.game_context([] {});

  CHECK(game.word_lists().words_of_length(5).size() == 12578);
  CHECK(&context.game_context([] {}).word_lists() == &game.word_lists());
}

}  // namespace
}  // namespace lancade
