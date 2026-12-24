// The routes for taking over as Game Master. The API suite's `takeover-routes` and
// `game-master-role` files cover these cases once `POST /api/heartbeat` (LANcade#70) is in; the
// cases may go once those files join the ported list.
#include "plugins/takeover-routes.hpp"

#include <catch2/catch_test_macros.hpp>
#include <catch2/matchers/catch_matchers_string.hpp>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>

#include "http/fake-client.hpp"
#include "plugins/game-master-role.hpp"
#include "server/fake-server.hpp"
#include "shared/constants.hpp"

namespace lancade {
namespace {

using Catch::Matchers::ContainsSubstring;
using Catch::Matchers::EndsWith;
using Catch::Matchers::StartsWith;
using testing::FakeServer;

/// How an event stream's chunked body ends.
constexpr const char* kStreamEnd = "0\r\n\r\n";

TEST_CASE("A player takes over through the routes, and the old key then points at their link") {
  FakeServer server;
  const std::string player_key = server.context().player_key();
  const std::string old_key = server.context().game_master_role().key();
  const std::string ada = server.join("Ada");
  server.context().game_master_role().heartbeat("page-1", std::nullopt);
  server.clock().advance(kTakeoverAfter);
  const auto ask = [&server, &player_key](const std::string& player_id) {
    return server.post("/api/takeover/request", {{"key", player_key}, {"playerId", player_id}});
  };

  CHECK(server.post("/api/takeover/answer", {{"key", old_key}}).status == 409);
  CHECK(ask("stranger").body == nlohmann::ordered_json{{"error", "not_a_player"}});
  const auto token = ask(ada).body.at("token");
  CHECK(ask(ada).body == nlohmann::ordered_json{{"error", "already_requested"}});
  CHECK(server.post("/api/takeover/answer", {{"key", player_key}, {"accept", true}}).status == 401);
  CHECK(server.post("/api/takeover/answer", {{"key", old_key}, {"accept", true}}).status == 200);
  CHECK(server.post("/api/takeover/claim", {{"key", player_key}, {"token", "nope"}}).status == 403);
  const auto key =
      server.post("/api/takeover/claim", {{"key", player_key}, {"token", token}}).body.at("key");

  CHECK(server.get("/api/takeover/check?key=" + key.get<std::string>()).status == 204);
  CHECK(server.get("/api/takeover/check?key=" + player_key).status == 401);
  CHECK(server.get("/api/state?key=" + old_key).body ==
        nlohmann::ordered_json{{"error", "game_master_handed_over"},
                               {"playerUrl", "/p/" + player_key + "?newGameMaster=Ada"}});
}

TEST_CASE("The Game Master's one event stream stays with its page until a take-over ends it") {
  FakeServer server;
  const std::string key = server.context().game_master_role().key();
  const auto events = [&key](const std::string& page) {
    return http::testing::raw_request("GET /api/events?key=" + key + "&page=" + page + " HTTP/1.1");
  };
  http::testing::FakeClient stale(server.router());
  stale.send(events("page-1"));
  http::testing::FakeClient page(server.router());
  page.send(events("page-1"));
  const std::string ada = server.join("Ada");

  CHECK_THAT(server.open("/api/events?key=" + key + "&page=page-2"),
             StartsWith("HTTP/1.1 409 Conflict\r\n"));
  CHECK(server.get("/api/state?key=" + key + "&page=page-2").body.at("error") ==
        "game_master_already_connected");
  CHECK_THAT(stale.drain(), EndsWith(kStreamEnd));
  server.clock().advance(kTakeoverAfter);
  server.post("/api/takeover/request", {{"key", server.context().player_key()}, {"playerId", ada}});
  server.clock().advance(kAnswerWithin);

  const std::string ended = page.drain();
  CHECK_THAT(ended, ContainsSubstring("event: handover\ndata: {\"playerUrl\":\"/p/" +
                                      server.context().player_key() + "?newGameMaster=Ada\"}\n\n"));
  CHECK_THAT(ended, EndsWith(kStreamEnd));
}

}  // namespace
}  // namespace lancade
