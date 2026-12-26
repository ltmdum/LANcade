// Last Word Standing, where no request reaches.
#include "lastWordStanding/lastwordstanding.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <vector>

#include "plugins/fake-game.hpp"
#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/types.hpp"
#include "shared/utils/clock.hpp"
#include "shared/utils/fake-random.hpp"
#include "test-host/virtual-clock.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;
using testing::FakeGameContext;

/// How long each turn and vote lasts.
constexpr std::chrono::milliseconds kTurn = 5s;

/// A clock whose time moves without running its timers, as a busy server's can run one late.
class LateClock final : public Clock {
 public:
  /// @copydoc Clock::now
  [[nodiscard]] std::int64_t now() const override { return now_; }

  /// @copydoc Clock::defer
  void defer(std::function<void()> work) override { work(); }

  /**
   * @brief Moves the time forward, running no timer.
   * @param by How far.
   */
  void move(std::chrono::milliseconds by) { now_ += by.count(); }

 private:
  /// @copydoc Clock::schedule
  /// Never runs it.
  [[nodiscard]] Timer schedule(std::function<void()> /*callback*/,
                               std::chrono::milliseconds /*delay*/, bool /*repeat*/) override {
    return {};
  }

  std::int64_t now_ = kClockStart;
};

/**
 * @brief The match as everyone sees it.
 * @param game The game.
 * @return Its `match`.
 */
nlohmann::ordered_json match_of(const LastWordStandingGame& game) {
  return game.get_state()["match"];
}

/**
 * @brief The player in the turn order at a place.
 * @param game The game, in a match.
 * @param place The place, from 0: the first player.
 * @return Their ID.
 */
std::string player_at(const LastWordStandingGame& game, std::size_t place) {
  return match_of(game)["order"].at(place).get<std::string>();
}

/**
 * @brief A refusal, as JSON.
 * @param reason Why.
 * @return It.
 */
nlohmann::ordered_json refusal(const std::string& reason) {
  return {{"ok", false}, {"reason", reason}};
}

TEST_CASE("Last Word Standing takes words only in a match, and starts no match while one is on") {
  // Every letter is A.
  FakeGameContext fake({0.0});
  const std::string ada = fake.player_store().join_player({.name = "Ada"}).player_id;
  fake.player_store().join_player({.name = "Bo"});
  LastWordStandingGame game(fake.context());

  CHECK(nlohmann::ordered_json(game.submit_word(ada, "Apple", std::nullopt)) ==
        refusal("round_not_active"));
  REQUIRE(game.start_round(kTurn).ok);
  CHECK_FALSE(game.start_round(kTurn).ok);
  REQUIRE(game.submit_word(player_at(game, 0), "Apple", std::nullopt).ok);
  CHECK_FALSE(game.start_round(kTurn).ok);
  CHECK(match_of(game)["id"] == 1);
}

TEST_CASE(
    "Last Word Standing refuses a word accepted in an earlier game of the session, unless "
    "reused words are allowed") {
  FakeGameContext fake({0.0});
  fake.player_store().join_player({.name = "Ada"});
  fake.player_store().join_player({.name = "Bo"});
  LastWordStandingGame first(fake.context());
  first.start_round(kTurn);
  REQUIRE(first.submit_word(player_at(first, 0), "Apple", std::nullopt).ok);
  REQUIRE(first.submit_votes(player_at(first, 1), "accept").ok);

  LastWordStandingGame second(fake.context());
  second.start_round(kTurn);
  const std::string player = player_at(second, 0);
  const WordReply refused = second.submit_word(player, "APPLE", std::nullopt);
  fake.session().word_reuse = false;

  CHECK(nlohmann::ordered_json(refused) == refusal("used_in_previous_game"));
  CHECK(second.submit_word(player, "apple", std::nullopt).ok);
}

TEST_CASE("Last Word Standing takes one vote, to accept or reject, from each other player") {
  FakeGameContext fake({0.0});
  for (const char* name : {"Ada", "Bo", "Cy"}) {
    fake.player_store().join_player({.name = name});
  }
  LastWordStandingGame game(fake.context());
  game.start_round(kTurn);
  REQUIRE(game.submit_word(player_at(game, 0), "Apple", std::nullopt).ok);
  const std::string voter = player_at(game, 1);

  CHECK(nlohmann::ordered_json(game.submit_votes("outsider", {{"decision", "accept"}})) ==
        refusal("not_eligible"));
  CHECK(nlohmann::ordered_json(game.submit_votes(voter, {{"decision", "maybe"}})) ==
        refusal("invalid_vote"));
  CHECK(game.submit_votes(voter, "accept").ok);
  CHECK(nlohmann::ordered_json(game.submit_votes(voter, {{"decision", "reject"}})) ==
        refusal("already_voted"));
  CHECK(match_of(game)["votes"]["acceptCount"] == 1);
}

TEST_CASE("Last Word Standing puts out a player whose word comes after their turn's end") {
  LateClock clock;
  testing::FakeRandom random({0.0});
  FakeGameContext fake;
  fake.player_store().join_player({.name = "Ada"});
  fake.player_store().join_player({.name = "Bo"});
  LastWordStandingGame game(GameContext(clock, random, fake.player_store(), fake.session(),
                                        fake.word_lists(), 3s, [] {}));
  game.start_round(kTurn);
  const std::string first = player_at(game, 0);
  clock.move(kTurn + 1ms);

  CHECK(nlohmann::ordered_json(game.submit_word(first, "Apple", std::nullopt)) ==
        refusal("time_up"));
  CHECK(match_of(game)["lastOutcome"] ==
        nlohmann::ordered_json{
            {"playerId", first}, {"word", nullptr}, {"outcome", "timeout"}, {"lastChance", false}});
}

TEST_CASE("Ejecting every player brought back ends the match with no winner") {
  FakeGameContext fake({0.0});
  fake.player_store().join_player({.name = "Ada"});
  fake.player_store().join_player({.name = "Bo"});
  LastWordStandingGame game(fake.context());
  game.start_round(kTurn);
  // Both run out of time, so both come back.
  fake.clock().advance(2 * kTurn);
  REQUIRE(match_of(game)["state"] == "revival-ready");

  for (const std::string& player : game.get_waiting_on()) {
    game.remove_player(player);
  }

  CHECK(game.get_lifecycle_stage() == LifecycleStage::complete);
  CHECK(match_of(game)["winnerIds"].empty());
  CHECK_FALSE(game.get_olympics_result().has_value());
}

TEST_CASE("Ejecting a player after a match drops them from its order and scores") {
  FakeGameContext fake({0.0});
  fake.player_store().join_player({.name = "Ada"});
  fake.player_store().join_player({.name = "Bo"});
  LastWordStandingGame game(fake.context());
  game.start_round(kTurn);
  const std::string winner = player_at(game, 0);
  const std::string loser = player_at(game, 1);
  REQUIRE(game.submit_word(winner, "Apple", std::nullopt).ok);
  REQUIRE(game.submit_votes(loser, "accept").ok);
  fake.clock().advance(kTurn);
  REQUIRE(game.get_lifecycle_stage() == LifecycleStage::complete);

  game.remove_player(loser);

  CHECK(match_of(game)["order"] == nlohmann::ordered_json::array({winner}));
  CHECK(match_of(game)["scores"] == nlohmann::ordered_json{{winner, 1}});
}

TEST_CASE("Last Word Standing plays the category chosen last, by name or at random") {
  // A random category is the first.
  FakeGameContext fake({0.0});
  fake.player_store().join_player({.name = "Ada"});
  fake.player_store().join_player({.name = "Bo"});
  const std::vector<std::string> categories = fake.session().categories;
  LastWordStandingGame game(fake.context());

  const auto named = game.select_category(categories.back());
  const auto random = game.select_random_category();
  game.start_round(kTurn);

  CHECK((named && named->category == categories.back()));
  CHECK((random && random->category == categories.front()));
  CHECK(match_of(game)["category"] == categories.front());
}

TEST_CASE("Last Word Standing has no podium before its match is finished") {
  FakeGameContext fake;
  const LastWordStandingGame game(fake.context());

  CHECK_FALSE(game.get_olympics_result().has_value());
}

}  // namespace
}  // namespace lancade
