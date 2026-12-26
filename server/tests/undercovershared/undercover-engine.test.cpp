// The Undercover engine, played through Undercover Agent, the first game on it, where the API
// suite has no case.
#include "undercovershared/undercover-engine.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>

#include "plugins/fake-game.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"
#include "undercoverAgent/undercoveragent.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;
using testing::FakeGameContext;

/// An Undercover Agent game with Ada, Bo and Cy joined.
struct Lobby {
  FakeGameContext fake;
  std::string ada = fake.player_store().join_player({.name = "Ada"}).player_id;
  std::string bo = fake.player_store().join_player({.name = "Bo"}).player_id;
  std::string cy = fake.player_store().join_player({.name = "Cy"}).player_id;
  UndercoverAgentGame game{fake.context()};
};

/**
 * @brief Starts a round and readies everyone, so the clues begin.
 * @param lobby The game.
 * @return The match once the clues begin.
 */
nlohmann::ordered_json play_to_clues(Lobby& lobby) {
  lobby.game.start_round(0ms);
  for (const std::string& id : {lobby.ada, lobby.bo, lobby.cy}) {
    lobby.game.submit_word(id, "REVEAL", std::nullopt);
    lobby.game.submit_word(id, "READY", std::nullopt);
  }
  return lobby.game.get_state()["match"];
}

TEST_CASE("The reveal takes REVEAL and READY once each, from the players in the round") {
  Lobby lobby;
  lobby.game.start_round(0ms);
  lobby.game.submit_word(lobby.ada, "REVEAL", std::nullopt);
  lobby.game.submit_word(lobby.ada, "READY", std::nullopt);

  CHECK(lobby.game.submit_word("stranger", "REVEAL", std::nullopt).reason == "not_participant");
  CHECK(lobby.game.submit_word(lobby.ada, "clue", std::nullopt).reason == "invalid_command");
  CHECK(lobby.game.submit_word(lobby.ada, "READY", std::nullopt).reason == "already_acted");
}

TEST_CASE("A ballot must name the player voted for") {
  Lobby lobby;
  const nlohmann::ordered_json clues = play_to_clues(lobby);
  for (const auto& id : clues["turnOrder"]) {
    lobby.game.submit_word(id, "clue" + id.get<std::string>(), std::nullopt);
  }

  CHECK(lobby.game.submit_votes(lobby.ada, nlohmann::ordered_json::object()).reason ==
        "invalid_vote");
  CHECK(lobby.game.submit_votes(lobby.ada, {{"targetPlayerId", ""}}).reason == "invalid_vote");
}

TEST_CASE("Ejecting a player in the lobby, or once someone has won, ends no round") {
  Lobby lobby;
  const std::string di = lobby.fake.player_store().join_player({.name = "Di"}).player_id;
  lobby.fake.player_store().remove_player(di);
  const bool in_lobby = lobby.game.remove_player(di);
  lobby.game.update_settings({{"winningScore", 1}});
  const nlohmann::ordered_json clues = play_to_clues(lobby);
  // A clue giving away the secret word scores the agent 2, enough to win.
  lobby.game.submit_word(clues["turnOrder"][0], clues["word"], std::nullopt);

  CHECK_FALSE(in_lobby);
  CHECK_FALSE(lobby.game.remove_player(lobby.bo));
  CHECK(lobby.game.get_lifecycle_stage() == LifecycleStage::complete);
}

TEST_CASE("The Game Master may change only the winning score, to a number") {
  Lobby lobby;

  const auto unknown = lobby.game.update_settings({{"rounds", 3}});
  const auto text = lobby.game.update_settings({{"winningScore", "3"}});

  CHECK((unknown && unknown->reason == "unknown_setting"));
  CHECK((text && text->reason == "invalid_value"));
  CHECK(lobby.game.get_state()["gameSettings"]["winningScore"] == 5);
}

}  // namespace
}  // namespace lancade
