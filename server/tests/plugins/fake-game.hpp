// A game for testing what hosts games: the least a game implements, and a context of stubs.
#pragma once

#include <chrono>
#include <nlohmann/json.hpp>
#include <string>
#include <vector>

#include "http/file-source.hpp"
#include "plugins/types.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/stores/session-store.hpp"
#include "shared/types.hpp"
#include "shared/utils/fake-random.hpp"
#include "shared/utils/word-list.hpp"
#include "test-host/virtual-clock.hpp"

namespace lancade::testing {

/// What a game's context reaches, as stubs a test controls: the virtual clock from
/// kClockStart, a random source giving the numbers the test chooses, fresh stores, and the
/// repo's word lists.
class FakeGameContext {
 public:
  /**
   * @brief Stubs for a game's context.
   * @param numbers What the random source gives, in order, then the last forever.
   */
  explicit FakeGameContext(std::vector<double> numbers = {0.5});

  /**
   * @brief A context on these stubs, which counts state changes, with a client grace of 3 s.
   * @return It. This must outlive it.
   */
  [[nodiscard]] GameContext context();

  /**
   * @brief The clock, to move it.
   * @return It.
   */
  [[nodiscard]] VirtualClock& clock();

  /**
   * @brief The players.
   * @return The player store.
   */
  [[nodiscard]] PlayerStore& player_store();

  /**
   * @brief The session.
   * @return It.
   */
  [[nodiscard]] Session& session();

  /**
   * @brief The word lists.
   * @return Them.
   */
  [[nodiscard]] WordLists& word_lists();

  /**
   * @brief How many times a game has said its state changed.
   * @return The count.
   */
  [[nodiscard]] int state_changes() const;

 private:
  VirtualClock clock_{kClockStart};
  FakeRandom random_;
  PlayerStore player_store_;
  Session session_;
  http::DiskFiles files_;
  WordLists word_lists_;
  int state_changes_ = 0;
};

/// A game with only the required methods: players join it, and its state is the time and the
/// players.
class FakeGame final : public Game {
 public:
  /**
   * @brief A game in the lobby.
   * @param context What it reaches.
   */
  explicit FakeGame(GameContext context);

  /// @copydoc Game::get_state
  [[nodiscard]] nlohmann::ordered_json get_state() const override;

  /// @copydoc Game::get_lifecycle_stage
  [[nodiscard]] LifecycleStage get_lifecycle_stage() const override;

  /// @copydoc Game::join_player
  JoinPlayerResult join_player(const JoinPlayerPayload& payload) override;

  /// @copydoc Game::get_waiting_on
  [[nodiscard]] std::vector<std::string> get_waiting_on() const override;

  /// @copydoc Game::remove_player
  bool remove_player(const std::string& player_id) override;

  /// @copydoc Game::start_round
  StartRoundResult start_round(std::chrono::milliseconds duration) override;

 private:
  GameContext context_;
};

/**
 * @brief A game whose port has landed, creating a FakeGame.
 * @param id Its id.
 * @param name Its name.
 * @return Its definition.
 */
[[nodiscard]] GameDefinition fake_definition(std::string id, std::string name);

}  // namespace lancade::testing
