// Which games the config file enables.
#include "plugins/config.hpp"

#include <catch2/catch_test_macros.hpp>
#include <catch2/matchers/catch_matchers_string.hpp>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "http/fake-files.hpp"
#include "http/file-source.hpp"
#include "plugins/fake-game.hpp"
#include "plugins/games-config.hpp"
#include "plugins/types.hpp"
#include "server/log.hpp"
#include "temporary-folder.hpp"

namespace lancade {
namespace {

using Catch::Matchers::ContainsSubstring;
using Catch::Matchers::Equals;

TEST_CASE("The config is the file GAMES_CONFIG_PATH names, else the built-in copy") {
  http::testing::FakeFiles files;
  files.add("/games.json",
            R"({"games":[{"id":"quickfire","displayName":"Quick Fire"},{"id":"telepathy"}]})");
  std::vector<std::pair<LogLevel, std::string>> logged;
  const Log log = [&logged](LogLevel level, std::string_view message) {
    logged.emplace_back(level, message);
  };
  const auto built_in = parse_games_config(kBuiltInGamesConfig);

  CHECK(load_games_config(files, "/games.json", log) ==
        std::vector<std::string>{"quickfire", "telepathy"});
  CHECK(load_games_config(files, "", log) == built_in);
  CHECK(logged.empty());
  CHECK(load_games_config(files, "/missing.json", log) == built_in);
  CHECK(logged == std::vector<std::pair<LogLevel, std::string>>{
                      {LogLevel::warn, "GAMES_CONFIG_PATH set but file not found: /missing.json"}});
}

TEST_CASE("A GAMES_CONFIG_PATH naming a folder is refused, as Node can't read it") {
  const testing::TemporaryFolder folder;
  const http::DiskFiles disk;
  const Log log = [](LogLevel, std::string_view) {};

  CHECK_THROWS_WITH(load_games_config(disk, folder.path(), log),
                    Equals("Failed to read games config: Could not read " + folder.path()));
}

TEST_CASE("A config the server can't use is refused, saying why") {
  for (
      const auto& [text, error] : std::vector<std::pair<std::string, std::string>>{
          {"{ games: ", "Invalid JSON in games.config.json: "},
          {"null", "games.config.json must be an object"},
          {"false", "games.config.json must be an object"},
          {"[]", R"(games.config.json must have a "games" array)"},
          {R"({ "games": "quickfire" })", R"(games.config.json must have a "games" array)"},
          {R"({ "games": ["quickfire"] })",
           R"(Invalid game entry in config: "quickfire" (must be an object with "id" field))"},
          {R"({ "games": [null] })",
           R"(Invalid game entry in config: null (must be an object with "id" field))"},
          {R"({ "games": [{ "displayName": "Quick Fire" }] })",
           R"(Invalid game entry in config: {"displayName":"Quick Fire"} (missing or invalid "id" field))"},
          {R"({ "games": [[]] })",
           R"(Invalid game entry in config: [] (missing or invalid "id" field))"},
          {R"({ "games": [{ "id": 123 }] })",
           R"(Invalid game entry in config: {"id":123} (missing or invalid "id" field))"},
      }) {
    INFO(text);
    CHECK_THROWS_WITH(parse_games_config(text), ContainsSubstring(error));
  }
}

TEST_CASE("A config naming a game there isn't, or no game, is refused; one not yet ported isn't") {
  GameDefinition unported;
  unported.id = "later";
  const std::vector<GameDefinition> games{testing::fake_definition("first", "First"), unported};

  CHECK_THROWS_WITH(initialize_games(games, {"first", "chess", "go"}),
                    Equals("Unknown game(s) in games.config.json: chess, go. Available games: "
                           "first, later"));
  CHECK_THROWS_WITH(initialize_games(games, {}),
                    Equals("No games enabled in games.config.json. Add at least one game."));
  CHECK(initialize_games(games, {"later", "first"}).get_default_game_id() == "first");
}

}  // namespace
}  // namespace lancade
