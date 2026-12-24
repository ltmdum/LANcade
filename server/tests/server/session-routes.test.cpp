// The routes every page uses.
#include "server/session-routes.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <nlohmann/json.hpp>
#include <string>

#include "server/fake-server.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;
using testing::FakeServer;

TEST_CASE("Joining takes a name of 1 to 20 characters once trimmed, counted as JavaScript does") {
  FakeServer server;
  const auto join = [&server](nlohmann::ordered_json body) {
    body["key"] = server.context().player_key();
    return server.post("/api/players/join", body).body;
  };
  std::string twenty_units;
  for (int i = 0; i < 10; ++i) {
    // Outside the Basic Multilingual Plane: two UTF-16 code units each.
    twenty_units += "\U0001F642";
  }

  CHECK(join({{"name", 123}}) == nlohmann::ordered_json{{"error", "name_invalid_type"}});
  CHECK(join(nlohmann::ordered_json::object()) ==
        nlohmann::ordered_json{{"error", "name_invalid_type"}});
  CHECK(join({{"name", " \t "}}) == nlohmann::ordered_json{{"error", "name_empty"}});
  CHECK(join({{"name", std::string(21, 'B')}}) ==
        nlohmann::ordered_json{{"error", "input_too_long"}});
  CHECK(join({{"name", twenty_units + "x"}}) ==
        nlohmann::ordered_json{{"error", "input_too_long"}});
  CHECK(join({{"name", "  " + twenty_units + " "}})["name"] == twenty_units);
}

TEST_CASE("A game takes no more players than its most, counting those waiting for a round") {
  FakeServer server;
  server.join("Ada");
  server.join("Bo");
  server.game_master("start", {{"durationMs", 60000}});
  server.clock().advance(4s);
  // Telepathy takes 20.
  for (int i = 3; i <= 20; ++i) {
    server.join("Player " + std::to_string(i));
  }

  const auto reply =
      server.post("/api/players/join", {{"key", server.context().player_key()}, {"name", "Last"}});

  CHECK(server.state()["waitingPlayers"].size() == 18);
  CHECK(reply.status == 400);
  CHECK(reply.body == nlohmann::ordered_json{{"error", "game_full"}});
}

TEST_CASE("The games route says which game is chosen, and which games are enabled") {
  FakeServer server;

  const auto reply = server.get("/api/games?key=" + server.context().player_key());

  CHECK(reply.body ==
        nlohmann::ordered_json{{"selectedGameId", "telepathy"},
                               {"games", server.context().registry().list_enabled_games()}});
}

}  // namespace
}  // namespace lancade
