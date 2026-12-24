// The Category Clash engine, played through Quick Fire, the first game on it.
#include "categoryclashshared/categoryclash-engine.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>

#include "plugins/fake-game.hpp"
#include "quickFire/quickfire.hpp"
#include "shared/api.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;
using testing::FakeGameContext;

/// A Quick Fire game whose rounds' letter is A and category Actors, the first built-in one, with
/// Ada and Bo joined.
struct Lobby {
  FakeGameContext fake{{0.0}};
  std::string ada = fake.player_store().join_player({.name = "Ada"}).player_id;
  std::string bo = fake.player_store().join_player({.name = "Bo"}).player_id;
  QuickFireGame game{fake.context()};
};

/**
 * @brief Plays the round to its vote: Ada and Bo each give a word, then finish.
 * @param lobby The game, its round in play.
 */
void play_to_vote(Lobby& lobby) {
  lobby.game.submit_word(lobby.ada, "Ava", std::nullopt);
  lobby.game.submit_word(lobby.bo, "Al", std::nullopt);
  lobby.game.finish_round(lobby.ada, 1);
  lobby.game.finish_round(lobby.bo, 1);
}

TEST_CASE("A word is for the round's category, named in any case, and isn't empty") {
  Lobby lobby;
  lobby.game.start_round(60s);

  CHECK(lobby.game.submit_word(lobby.ada, "Ava", "  actors ").ok);
  CHECK(lobby.game.submit_word(lobby.ada, "Ada", "").ok);
  CHECK(lobby.game.submit_word(lobby.ada, "Alan", "Animals").reason == "invalid_category");
  CHECK(lobby.game.submit_word(lobby.ada, " ", std::nullopt).reason == "empty");
}

TEST_CASE("A player joining during play is in the round") {
  Lobby lobby;
  lobby.game.start_round(60s);

  const std::string cy = lobby.game.join_player({.name = "Cy"}).player_id;

  CHECK(lobby.game.get_state()["round"]["participants"] ==
        nlohmann::ordered_json{lobby.ada, lobby.bo, cy});
}

TEST_CASE("Each word giver votes once, and only during the vote") {
  Lobby lobby;
  lobby.game.start_round(60s);

  const GameReply early = lobby.game.submit_votes(lobby.ada, nlohmann::ordered_json::array());
  play_to_vote(lobby);
  lobby.game.submit_votes(lobby.ada, nlohmann::ordered_json::array());
  const GameReply again = lobby.game.submit_votes(lobby.ada, nlohmann::ordered_json::array());

  CHECK(early.reason == "not_voting");
  CHECK(again.reason == "already_voted");
}

TEST_CASE("After the results, an ejected player leaves them, and the round can't be ended") {
  Lobby lobby;
  lobby.game.start_round(60s);
  play_to_vote(lobby);
  lobby.game.submit_votes(lobby.ada, nlohmann::ordered_json::array());
  lobby.game.submit_votes(lobby.bo, nlohmann::ordered_json::array());

  lobby.fake.player_store().remove_player(lobby.bo);
  lobby.game.remove_player(lobby.bo);

  const auto results = lobby.game.get_state()["round"]["resultsByPlayer"];
  CHECK(results.size() == 1);
  CHECK(results.contains(lobby.ada));
  const auto ended = lobby.game.end_game();
  CHECK((ended && ended->reason == "not_active"));
}

}  // namespace
}  // namespace lancade
