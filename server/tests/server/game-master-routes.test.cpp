// The routes only the Game Master may use.
#include "server/game-master-routes.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <nlohmann/json.hpp>
#include <string>
#include <vector>

#include "server/fake-server.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;
using testing::FakeServer;

/**
 * @brief Acts as Game Master: `POST /api/game-master/<action>` with the Game Master key.
 * @param server The server.
 * @param action The route's last part.
 * @param body The rest of the body.
 * @return The reply.
 */
testing::JsonReply game_master(FakeServer& server, const std::string& action,
                               nlohmann::ordered_json body = nlohmann::ordered_json::object()) {
  body["key"] = server.context().game_master_role().key();
  return server.post("/api/game-master/" + action, body);
}

/**
 * @brief Loses the Telepathy level being played: the player who doesn't hold the lowest card
 * places theirs.
 * @param server The server, with two players.
 */
void lose_level(FakeServer& server) {
  const nlohmann::ordered_json hands = server.state()["telepathy"]["hands"];
  std::string lowest_holder;
  int lowest = 101;
  for (const auto& [id, hand] : hands.items()) {
    if (hand.front().get<int>() < lowest) {
      lowest = hand.front().get<int>();
      lowest_holder = id;
    }
  }
  for (const auto& [id, hand] : hands.items()) {
    if (id != lowest_holder) {
      server.post("/api/round/action", {{"key", server.context().player_key()},
                                        {"playerId", id},
                                        {"action", {{"type", "place"}}}});
    }
  }
}

TEST_CASE("A round's length is read as JavaScript's parseInt reads it, and must be above zero") {
  FakeServer server;

  // With no players, a length that passes is refused for want of players.
  for (const nlohmann::ordered_json& duration :
       std::vector<nlohmann::ordered_json>{-10, 0, nullptr, "abc", "-5", true, " "}) {
    INFO(duration.dump());
    CHECK(game_master(server, "start", {{"durationMs", duration}}).body ==
          nlohmann::ordered_json{{"error", "invalid_duration"}});
  }
  for (const nlohmann::ordered_json& duration :
       std::vector<nlohmann::ordered_json>{" +42ms", 1.5, "7", 60000}) {
    INFO(duration.dump());
    CHECK(game_master(server, "start", {{"durationMs", duration}}).body ==
          nlohmann::ordered_json{{"error", "not_enough_players"}});
  }
}

TEST_CASE("The Game Master routes refuse an unknown game, no player to eject, and no settings") {
  FakeServer server;
  const auto error = [](const char* code) { return nlohmann::ordered_json{{"error", code}}; };

  CHECK(game_master(server, "game", {{"gameId", "chess"}}).body == error("unknown_game"));
  CHECK(game_master(server, "game", {{"gameId", 5}}).body == error("unknown_game"));
  CHECK(game_master(server, "eject").body == error("invalid_player"));
  CHECK(game_master(server, "eject", {{"playerId", ""}}).body == error("invalid_player"));
  CHECK(game_master(server, "settings").body == error("invalid_request"));
  CHECK(game_master(server, "settings", {{"settings", 5}}).body == error("invalid_request"));
  // JavaScript's typeof takes an array as an object.
  CHECK(game_master(server, "settings", {{"settings", nlohmann::ordered_json::array()}}).status ==
        200);
}

TEST_CASE("A round doesn't start after its countdown once too few players are left") {
  FakeServer server;
  server.join("Ada");
  const std::string bo = server.join("Bo");
  game_master(server, "start", {{"durationMs", 60000}});

  game_master(server, "eject", {{"playerId", bo}});
  server.clock().advance(4s);

  CHECK(server.state()["lifecycleStage"] == "lobby");
  CHECK(server.state()["pendingStart"].is_null());
}

TEST_CASE("Between levels, a player may be ejected only once offline, and too few left end it") {
  FakeServer server;
  server.join("Ada");
  const std::string bo = server.join("Bo");
  game_master(server, "start", {{"durationMs", 60000}});
  server.clock().advance(4s);
  lose_level(server);

  const auto too_soon = game_master(server, "eject", {{"playerId", bo}});
  server.clock().advance(15s);
  const auto offline = game_master(server, "eject", {{"playerId", bo}});

  CHECK(too_soon.body == nlohmann::ordered_json{{"error", "not_ejectable_now"}});
  CHECK(offline.status == 200);
  CHECK(server.state()["lifecycleStage"] == "lobby");
  CHECK(server.state()["ejection"] == nlohmann::ordered_json{{"name", "Bo"}, {"ended", "game"}});
}

}  // namespace
}  // namespace lancade
