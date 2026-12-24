// The routes players act through during a game.
#include "plugins/round-routes.hpp"

#include <catch2/catch_test_macros.hpp>
#include <nlohmann/json.hpp>
#include <string>

#include "server/fake-server.hpp"

namespace lancade {
namespace {

using testing::FakeServer;

/**
 * @brief A game's refusal, as the round routes send it.
 * @param reason Why.
 * @return The body.
 */
nlohmann::ordered_json refusal(const std::string& reason) {
  return {{"ok", false}, {"reason", reason}};
}

TEST_CASE("Only a current player, or the Game Master, may act in a round, with a valid key") {
  FakeServer server;
  const std::string ada = server.join("Ada");
  const std::string as_player = "?key=" + server.context().player_key();
  const nlohmann::ordered_json place = {{"type", "place"}};

  const auto wrong_key = server.post("/api/round/action?key=WRONGKEY", {{"playerId", ada}});
  const auto stranger = server.post("/api/round/action" + as_player, {{"playerId", "someone"}});
  const auto nobody = server.post("/api/round/votes" + as_player, {{"votes", {{"w1", true}}}});
  const auto game_master = server.post(
      "/api/round/action?key=" + server.context().game_master_role().key(), {{"action", place}});
  const auto voter = server.post("/api/round/votes" + as_player,
                                 {{"playerId", ada}, {"downvotedWordIds", {"w1"}}});

  CHECK(wrong_key.status == 401);
  CHECK(stranger.status == 403);
  CHECK(stranger.body == nlohmann::ordered_json{{"error", "not_a_player"}});
  CHECK(nobody.status == 403);
  CHECK(game_master.body == refusal("not_playing"));
  CHECK(voter.body == refusal("not_supported"));
}

TEST_CASE("A word must be text of 1 to 100 characters once trimmed before the game sees it") {
  FakeServer server;
  const std::string ada = server.join("Ada");
  const auto submit = [&server, &ada](nlohmann::ordered_json body) {
    body["key"] = server.context().player_key();
    body["playerId"] = ada;
    return server.post("/api/round/submit", body).body;
  };

  CHECK(submit({{"word", 42}}) == nlohmann::ordered_json{{"error", "word_invalid_type"}});
  CHECK(submit({{"word", nullptr}}) == nlohmann::ordered_json{{"error", "word_empty"}});
  CHECK(submit(nlohmann::ordered_json::object()) ==
        nlohmann::ordered_json{{"error", "word_empty"}});
  CHECK(submit({{"word", std::string(101, 'a')}}) ==
        nlohmann::ordered_json{{"error", "input_too_long"}});
  // Telepathy takes no words.
  CHECK(submit({{"word", std::string(100, 'a')}, {"category", "Fruit"}}) ==
        refusal("not_supported"));
}

TEST_CASE("Finishing a round needs a round ID JavaScript's parseInt reads, and a timed game") {
  FakeServer server;
  const std::string ada = server.join("Ada");
  const auto finish = [&server, &ada](const nlohmann::ordered_json& round_id) {
    return server
        .post("/api/round/finish",
              {{"key", server.context().player_key()}, {"playerId", ada}, {"roundId", round_id}})
        .body;
  };

  CHECK(finish("abc") == nlohmann::ordered_json{{"error", "invalid_round"}});
  CHECK(finish(nullptr) == nlohmann::ordered_json{{"error", "invalid_round"}});
  // Telepathy has no timed rounds.
  CHECK(finish("1") == nlohmann::ordered_json{{"error", "not_supported"}});
}

}  // namespace
}  // namespace lancade
