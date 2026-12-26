// 5 Letter Word: everyone guesses the same secret 5-letter word, with six tries each, and the
// first to solve it wins.
#pragma once

#include <chrono>
#include <cstddef>
#include <cstdint>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {

/// `FiveLetterWordMatchState['state']`: where the round is. A game is one round.
enum class FiveLetterWordStep : std::uint8_t { idle, active, grace, finished };

/// `PlayerGridRow`: a guess on a player's grid, and how it scored.
struct PlayerGridRow {
  std::string word;
  std::vector<LetterStatus> letters;
};

/// `PlayerGameState`: a player's grid in the round.
struct PlayerGameState {
  std::string player_id;
  /// Their name as the round started.
  std::string player_name;
  std::vector<PlayerGridRow> grid;
  bool solved = false;
};

/// `RowBestResult`: the best guess anyone has made on a row: the most letters in place, then
/// the most elsewhere in the word.
struct RowBestResult {
  std::vector<LetterStatus> letters;
  int green_count = 0;
  int yellow_count = 0;
};

/// `PlayerFinishInfo`: how a player finished, in the order they did.
struct PlayerFinishInfo {
  std::string player_id;
  std::string player_name;
  /// The row they solved it on, from 1; nullopt when they didn't.
  std::optional<std::size_t> solved_at_row = std::nullopt;
  bool solved = false;
};

/// `FiveLetterWordMatchState`: the round as everyone sees it.
struct FiveLetterWordMatchState {
  std::int64_t id = 0;
  FiveLetterWordStep state = FiveLetterWordStep::idle;
  std::vector<PlayerGameState> player_states;
  std::vector<RowBestResult> row_bests;
  /// The secret word, shown once someone has solved it or the round is over.
  std::optional<std::string> target_word = std::nullopt;
  std::optional<std::string> winner_id = std::nullopt;
  std::optional<std::string> winner_name = std::nullopt;
  std::optional<std::int64_t> grace_ends_at = std::nullopt;
  std::vector<PlayerFinishInfo> finish_order;
};

/**
 * @brief Writes a grid row as JSON.
 * @param json Where.
 * @param row The row.
 */
void to_json(nlohmann::ordered_json& json, const PlayerGridRow& row);

/// @copydoc to_json(nlohmann::ordered_json&, const PlayerGridRow&)
void to_json(nlohmann::ordered_json& json, const PlayerGameState& player);

/// @copydoc to_json(nlohmann::ordered_json&, const PlayerGridRow&)
void to_json(nlohmann::ordered_json& json, const RowBestResult& best);

/// @copydoc to_json(nlohmann::ordered_json&, const PlayerGridRow&)
void to_json(nlohmann::ordered_json& json, const PlayerFinishInfo& finish);

/// @copydoc to_json(nlohmann::ordered_json&, const PlayerGridRow&)
void to_json(nlohmann::ordered_json& json, const FiveLetterWordMatchState& match);

/// A player's place in the finish order, as the game holds it.
struct FiveLetterWordFinish {
  std::string player_id;
  /// The row they solved it on, from 1; nullopt when they didn't.
  std::optional<std::size_t> solved_at_row = std::nullopt;
};

/// The round as the game holds it (Node's `Match`).
struct FiveLetterWordMatch {
  std::int64_t id = 0;
  FiveLetterWordStep state = FiveLetterWordStep::idle;
  std::string target_word;
  /// Each player's grid, by ID, in the order they joined.
  nlohmann::ordered_map<std::string, PlayerGameState> player_states;
  std::optional<std::string> winner_id = std::nullopt;
  std::optional<std::int64_t> grace_ends_at = std::nullopt;
  std::vector<FiveLetterWordFinish> finish_order;
};

/// 5 Letter Word. Each player guesses the round's secret word on their own grid of six rows,
/// each guess scored letter by letter. The first to solve it wins, and the others guess on
/// through a grace period; the round ends when it does, or once nobody is left guessing. In hard
/// mode a guess keeps every letter found in place. It never waits on anyone: taking time over
/// a guess is part of play.
class FiveLetterWordGame final : public Game {
 public:
  /**
   * @brief A game in the lobby, which won't repeat the secret words the session has used.
   * @param context What it reaches.
   * @throws std::runtime_error When a word list isn't there.
   */
  explicit FiveLetterWordGame(GameContext context);

  /// @copydoc Game::get_state
  [[nodiscard]] nlohmann::ordered_json get_state() const override;

  /// @copydoc Game::get_lifecycle_stage
  [[nodiscard]] LifecycleStage get_lifecycle_stage() const override;

  /// @copydoc Game::join_player
  /// A player who joins mid-round plays from the next round.
  JoinPlayerResult join_player(const JoinPlayerPayload& payload) override;

  /// @copydoc Game::get_waiting_on
  /// Nobody: taking time over a guess is part of play.
  [[nodiscard]] std::vector<std::string> get_waiting_on() const override;

  /// @copydoc Game::remove_player
  /// Nothing to drop: each round starts from the players who remain, and nobody is ejected
  /// mid-round, as the game never waits on anyone. Always false.
  bool remove_player(const std::string& player_id) override;

  /// @copydoc Game::start_round
  /// Picks a secret word the session hasn't used, for every player. The host starts a round
  /// only with a player.
  StartRoundResult start_round(std::chrono::milliseconds duration) override;

  /// @copydoc Game::submit_word
  /// A guess on the player's own grid, with how it scored.
  WordReply submit_word(const std::string& player_id, const std::string& word,
                        const std::optional<std::string>& category) override;

  /// @copydoc Game::end_game
  /// The round is over: anyone who hasn't solved it finishes without.
  std::optional<GameReply> end_game() override;

  /// @copydoc Game::update_settings
  /// Between rounds: `hardMode`, 1 or 0, and `gracePeriodSeconds`, a whole number from 15 to
  /// 300. Any other value is ignored.
  std::optional<GameReply> update_settings(const nlohmann::ordered_json& settings) override;

  /// @copydoc Game::get_olympics_result
  /// Once the round is over, if anyone solved it: the first to solve it, then the second and
  /// the rest, or the third. With fewer than three solvers, those who didn't share the next place.
  [[nodiscard]] std::optional<OlympicsResult> get_olympics_result() const override;

 private:
  /**
   * @brief Why a guess is refused, if it is.
   * @param player The player's grid.
   * @param word The guess, uppercase.
   * @return `already_solved`, `out_of_guesses`, `invalid_length`, `invalid_word` or
   * `hard_mode_wrong_position`; nullopt for a guess that counts.
   */
  [[nodiscard]] std::optional<std::string> refuse_guess(const PlayerGameState& player,
                                                        const std::string& word) const;

  /**
   * @brief A player has solved it: the first wins, and the others guess on through the grace
   * period unless nobody is left guessing.
   * @param player The player's grid.
   */
  void solved(PlayerGameState& player);

  /**
   * @brief Whether every player has solved it or run out of guesses.
   * @return True when nobody is left guessing.
   */
  [[nodiscard]] bool all_done() const;

  /// Adds everyone who hasn't solved it to the finish order, without a row.
  void finish_unsolved();

  /// Ends the round: anyone still guessing finishes without solving it.
  void end_round();

  /// Starts the grace period after the first solve, which ends the round once it runs out.
  void start_grace_period();

  /**
   * @brief The round as everyone sees it.
   * @return It.
   */
  [[nodiscard]] FiveLetterWordMatchState build_match_state() const;

  GameContext context_;
  /// The words a guess may be, kept by the server's word lists.
  const std::vector<std::string>* valid_words_;
  /// The words a secret word is picked from, kept by the server's word lists.
  const std::vector<std::string>* answer_words_;
  FiveLetterWordMatch match_;
  bool hard_mode_ = false;
  int grace_period_seconds_;
  Timer grace_timer_;
};

}  // namespace lancade
