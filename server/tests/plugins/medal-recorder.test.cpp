// Adding each finished game's medals to the session's tally.
#include "plugins/medal-recorder.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "plugins/types.hpp"
#include "shared/olympics.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/stores/session-store.hpp"
#include "shared/types.hpp"

namespace lancade {
namespace {

/// A game that finishes when told, with Ada first and Bo second of two.
class FinishingGame final : public Game {
 public:
  /// The game is complete from now on.
  void finish() { stage_ = LifecycleStage::complete; }

  /// The game is back in the lobby.
  void restart() { stage_ = LifecycleStage::lobby; }

  /// @copydoc Game::get_state
  [[nodiscard]] nlohmann::ordered_json get_state() const override { return {}; }

  /// @copydoc Game::get_lifecycle_stage
  [[nodiscard]] LifecycleStage get_lifecycle_stage() const override { return stage_; }

  /// @copydoc Game::join_player
  JoinPlayerResult join_player(const JoinPlayerPayload& /*payload*/) override { return {}; }

  /// @copydoc Game::get_waiting_on
  [[nodiscard]] std::vector<std::string> get_waiting_on() const override { return {}; }

  /// @copydoc Game::remove_player
  bool remove_player(const std::string& /*player_id*/) override { return false; }

  /// @copydoc Game::start_round
  StartRoundResult start_round(std::chrono::milliseconds /*duration*/) override { return {}; }

  /// @copydoc Game::get_olympics_result
  [[nodiscard]] std::optional<OlympicsResult> get_olympics_result() const override {
    return OlympicsResult{.podium = {{"Ada"}, {"Bo"}}, .player_count = 2};
  }

 private:
  LifecycleStage stage_ = LifecycleStage::lobby;
};

/**
 * @brief A player's medals in a tally.
 * @param gold Golds.
 * @param silver Silvers.
 * @return Their counts.
 */
MedalCounts medals(int gold, int silver) {
  return {.gold = gold, .silver = silver, .bronze = 0, .total = gold + silver};
}

TEST_CASE(
    "Medal tallies add up by name, in the order names first appear, and none add up to none") {
  const MedalTally first{{"Bo", medals(1, 0)}};
  const MedalTally second{{"Ada", medals(0, 1)}, {"Bo", medals(0, 1)}};

  CHECK(nlohmann::ordered_json(merge_medal_tallies({first, second})) ==
        nlohmann::ordered_json(MedalTally{{"Bo", medals(1, 1)}, {"Ada", medals(0, 1)}}));
  CHECK(merge_medal_tallies({}).empty());
  CHECK(merge_medal_tallies({MedalTally{}, MedalTally{}}).empty());
}

TEST_CASE("A game's medals are recorded once per finish, and move with a player who renames") {
  Session session;
  MedalRecorder recorder(session);
  FinishingGame game;

  recorder.record(game);
  const bool none_before = !session.medal_tally.has_value();
  game.finish();
  recorder.record(game);
  recorder.record(game);
  game.restart();
  recorder.record(game);
  game.finish();
  recorder.record(game);
  recorder.rename("Ada", "Adele");
  recorder.rename("Nobody", "Anyone");

  CHECK(none_before);
  CHECK(nlohmann::ordered_json(session.medal_tally) ==
        nlohmann::ordered_json(MedalTally{{"Bo", medals(0, 2)}, {"Adele", medals(2, 0)}}));
  CHECK(recorder.has_medals("adele"));
  CHECK(!recorder.has_medals("Ada"));
}

}  // namespace
}  // namespace lancade
