// Who may join the current game, and who waits for the round to end to join it.
#include "plugins/waiting-players.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <nlohmann/json.hpp>
#include <string>

#include "server/fake-server.hpp"
#include "server/settings.hpp"
#include "shared/olympics.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;
using testing::FakeServer;

/**
 * @brief Starts a Telepathy level with Ada and Bo, through its countdown.
 * @param server The server.
 */
void start_level(FakeServer& server) {
  server.join("Ada");
  server.join("Bo");
  server.game_master("start", {{"durationMs", 60000}});
  server.clock().advance(4s);
}

/**
 * @brief Joins with the player key, perhaps as someone who already has an ID.
 * @param server The server.
 * @param name The name.
 * @param player_id The ID the device holds, if any.
 * @return The reply.
 */
testing::JsonReply join_as(FakeServer& server, const std::string& name,
                           const std::string& player_id = {}) {
  nlohmann::ordered_json body{{"key", server.context().player_key()}, {"name", name}};
  if (!player_id.empty()) {
    body["playerId"] = player_id;
  }
  return server.post("/api/players/join", body);
}

TEST_CASE("Someone who joins mid-round waits, then joins the game with their ID once it ends") {
  FakeServer server;
  start_level(server);

  const auto carol = join_as(server, "Carol");
  const std::string id = carol.body["playerId"];
  const nlohmann::ordered_json waiting = server.state();
  server.game_master("end");
  const nlohmann::ordered_json ended = server.state();

  CHECK(carol.body["waiting"] == true);
  CHECK(waiting["waitingPlayers"] == nlohmann::ordered_json{{{"id", id}, {"name", "Carol"}}});
  CHECK(waiting["players"].size() == 2);
  CHECK(waiting["playerColours"].contains(id));
  CHECK(ended["waitingPlayers"].empty());
  CHECK(ended["players"].back() == nlohmann::ordered_json{{"id", id}, {"name", "Carol"}});
}

TEST_CASE("Nobody may take a waiting player's name in any case, but they may change it") {
  FakeServer server;
  start_level(server);
  const std::string carol = server.join("Carol");

  const auto taken = join_as(server, "carol");
  const auto renamed = join_as(server, "Caz", carol);

  CHECK(taken.status == 409);
  CHECK(taken.body == nlohmann::ordered_json{{"error", "name_taken"}});
  CHECK(renamed.body ==
        nlohmann::ordered_json{{"playerId", carol}, {"name", "Caz"}, {"waiting", true}});
  CHECK(server.state()["waitingPlayers"] ==
        nlohmann::ordered_json{{{"id", carol}, {"name", "Caz"}}});
}

TEST_CASE("A waiting player's medals move with their new name, which can't be another's medals") {
  FakeServer server;
  server.context().session().medal_tally =
      MedalTally{{"Priya", {.gold = 1, .silver = 0, .bronze = 0, .total = 1}},
                 {"Dee", {.gold = 0, .silver = 1, .bronze = 0, .total = 1}}};
  start_level(server);
  const std::string priya = server.join("Priya");

  const auto refused = join_as(server, "DEE", priya);
  join_as(server, "Pri", priya);

  CHECK(refused.body == nlohmann::ordered_json{{"error", "name_taken"}});
  CHECK(server.state()["olympics"].contains("Pri"));
  CHECK_FALSE(server.state()["olympics"].contains("Priya"));
}

TEST_CASE("The Game Master may eject a waiting player mid-round, with no notice") {
  FakeServer server;
  start_level(server);
  const std::string carol = server.join("Carol");

  const auto reply = server.game_master("eject", {{"playerId", carol}});
  const nlohmann::ordered_json state = server.state();

  CHECK(reply.body == nlohmann::ordered_json{{"ok", true}});
  CHECK(state["waitingPlayers"].empty());
  CHECK(state["lifecycleStage"] == "playing");
  CHECK(state["ejection"].is_null());
}

TEST_CASE("A waiting player makes up the numbers when an ejection ends the round") {
  FakeServer server;
  const std::string ada = server.join("Ada");
  server.game_master("game", {{"gameId", "quickfire"}});
  server.game_master("start", {{"durationMs", 10000}});
  server.clock().advance(4s);
  const std::string carol = server.join("Carol");
  const std::string letter = server.state()["round"]["letter"];
  server.post("/api/round/submit",
              {{"key", server.context().player_key()}, {"playerId", ada}, {"word", letter + "ap"}});
  // The vote waits on Ada until she holds it up.
  server.clock().advance(30s);

  server.game_master("eject", {{"playerId", ada}});
  const nlohmann::ordered_json state = server.state();

  CHECK(state["lifecycleStage"] == "complete");
  CHECK(state["ejection"] == nlohmann::ordered_json{{"name", "Ada"}, {"ended", nullptr}});
  CHECK(state["players"] == nlohmann::ordered_json{{{"id", carol}, {"name", "Carol"}}});
}

TEST_CASE("A session reset forgets the waiting players") {
  ServerSettings settings;
  settings.first_player_game_master = true;
  settings.reset_when_empty = 5s;
  FakeServer server(settings);
  server.post("/api/heartbeat?key=" + server.context().player_key(),
              nlohmann::ordered_json::object());
  start_level(server);
  server.join("Carol");

  // Nobody sends a heartbeat after the first, so the session resets 15 s, then 5 s more, after it.
  server.clock().advance(20s);
  const nlohmann::ordered_json state = server.state();

  CHECK(state["players"].empty());
  CHECK(state["waitingPlayers"].empty());
}

}  // namespace
}  // namespace lancade
