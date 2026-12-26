// Alphabet Race, where no request reaches.
#include "alphabetRace/alphabetrace.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>

#include "plugins/fake-game.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;
using testing::FakeGameContext;

/// How long each vote lasts.
constexpr std::chrono::milliseconds kVote = 5s;

/**
 * @brief The race as everyone sees it.
 * @param game The game.
 * @return Its `match`.
 */
nlohmann::ordered_json match_of(const AlphabetRaceGame& game) { return game.get_state()["match"]; }

/**
 * @brief An action's reply, as JSON.
 * @param game The game.
 * @param action The action.
 * @return The reply, or null when the game has no actions.
 */
nlohmann::ordered_json act(AlphabetRaceGame& game, const nlohmann::ordered_json& action) {
  const auto reply = game.handle_action("", action);
  return reply ? nlohmann::ordered_json(*reply) : nlohmann::ordered_json();
}

/**
 * @brief A refusal, as JSON.
 * @param reason Why.
 * @return It.
 */
nlohmann::ordered_json refusal(const std::string& reason) {
  return {{"ok", false}, {"reason", reason}};
}

TEST_CASE("Alphabet Race deals the letters in Node's order for the same random numbers") {
  FakeGameContext fake({0.0});
  fake.player_store().join_player({.name = "Ada"});
  fake.player_store().join_player({.name = "Bo"});
  AlphabetRaceGame game(fake.context());

  game.start_round(kVote);

  const nlohmann::ordered_json match = match_of(game);
  std::string letters;
  for (const auto& letter : match["letterSequence"]) {
    letters += letter.get<std::string>();
  }
  CHECK(letters == "BCDEFGHIJKLMNOPQRSTUVWXYZA");
  CHECK(match["currentLetter"] == "B");
}

TEST_CASE(
    "Alphabet Race refuses a word accepted in an earlier game of the session, unless reused "
    "words are allowed") {
  // Every race starts on B.
  FakeGameContext fake({0.0});
  const std::string ada = fake.player_store().join_player({.name = "Ada"}).player_id;
  const std::string bo = fake.player_store().join_player({.name = "Bo"}).player_id;
  AlphabetRaceGame first(fake.context());
  first.start_round(kVote);
  REQUIRE(first.submit_word(ada, "Bee", std::nullopt).ok);
  REQUIRE(first.submit_votes(bo, "accept").ok);

  AlphabetRaceGame second(fake.context());
  second.start_round(kVote);
  const WordReply refused = second.submit_word(ada, "BEE", std::nullopt);
  fake.session().word_reuse = false;

  CHECK(nlohmann::ordered_json(refused) == refusal("used_in_previous_game"));
  CHECK(second.submit_word(ada, "bee", std::nullopt).ok);
}

TEST_CASE("The Game Master skips a letter only during a race, cutting its vote short") {
  FakeGameContext fake({0.0});
  const std::string ada = fake.player_store().join_player({.name = "Ada"}).player_id;
  const std::string bo = fake.player_store().join_player({.name = "Bo"}).player_id;
  AlphabetRaceGame game(fake.context());
  const nlohmann::ordered_json skip{{"type", "skipLetter"}};
  CHECK(act(game, skip) == refusal("not_active"));
  game.start_round(kVote);
  REQUIRE(game.submit_word(ada, "Bee", std::nullopt).ok);

  CHECK(act(game, skip) == nlohmann::ordered_json{{"ok", true}});

  const nlohmann::ordered_json match = match_of(game);
  CHECK(match["state"] == "racing");
  CHECK(match["completedCount"] == 1);
  CHECK(match["currentLetter"] == "C");
  CHECK(match["submittedWord"].is_null());
  CHECK(match["scores"] == nlohmann::ordered_json{{ada, 0}, {bo, 0}});
  CHECK(nlohmann::ordered_json(game.submit_votes(bo, "accept")) == refusal("not_voting"));
}

TEST_CASE("Alphabet Race's only action is skipLetter, given as an object") {
  FakeGameContext fake;
  AlphabetRaceGame game(fake.context());

  CHECK(act(game, nullptr) == refusal("invalid_action"));
  CHECK(act(game, "skipLetter") == refusal("invalid_action"));
  CHECK(act(game, nlohmann::ordered_json::array()) == refusal("unknown_action"));
  CHECK(act(game, {{"type", "place"}}) == refusal("unknown_action"));
}

TEST_CASE("Ejecting a player never ends a race early") {
  FakeGameContext fake;
  fake.player_store().join_player({.name = "Ada"});
  const std::string bo = fake.player_store().join_player({.name = "Bo"}).player_id;
  AlphabetRaceGame game(fake.context());
  game.start_round(kVote);

  CHECK_FALSE(game.remove_player(bo));
  CHECK(game.get_lifecycle_stage() == LifecycleStage::playing);
}

TEST_CASE("Alphabet Race has no podium before its race is finished") {
  FakeGameContext fake;
  const AlphabetRaceGame game(fake.context());

  CHECK_FALSE(game.get_olympics_result().has_value());
}

}  // namespace
}  // namespace lancade
