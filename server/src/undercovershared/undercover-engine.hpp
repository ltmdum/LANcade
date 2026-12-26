// The Undercover engine: a round in which everyone but the agent sees the secret word, everyone
// gives clues, and the players vote out whoever they think is the agent. Undercover Agent and
// Double Bluff are built on it.
#pragma once

#include <chrono>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"
#include "undercovershared/match.hpp"
#include "undercovershared/scoring.hpp"

namespace lancade {

/// The Undercover engine: the part of `createGame` that Undercover Agent and Double Bluff share.
/// A round starts in the reveal, where each participant sees their role and says when they are
/// ready; then each game takes clues its own way; then everyone votes, again after a tie. An
/// agent voted out guesses the word. Points add up over rounds until someone reaches the
/// winning score. A game derives from it and gives its clues through the hooks.
class UndercoverEngine : public Game {
 public:
  /// @copydoc Game::get_state
  [[nodiscard]] nlohmann::ordered_json get_state() const override;

  /// @copydoc Game::get_lifecycle_stage
  [[nodiscard]] LifecycleStage get_lifecycle_stage() const override;

  /// @copydoc Game::join_player
  /// A new player starts on 0 points.
  JoinPlayerResult join_player(const JoinPlayerPayload& payload) override;

  /// @copydoc Game::get_waiting_on
  [[nodiscard]] std::vector<std::string> get_waiting_on() const override;

  /// @copydoc Game::remove_player
  /// Their points go; during a round, the round ends with no points.
  bool remove_player(const std::string& player_id) override;

  /// @copydoc Game::start_round
  /// Every player takes part, with a secret word not used yet this session and an agent picked
  /// at random. The host has already checked there are 3 players or more.
  StartRoundResult start_round(std::chrono::milliseconds duration) override;

  /// @copydoc Game::submit_word
  /// `REVEAL` or `READY` in the reveal, a clue while clues are given, the agent's guess once
  /// voted out.
  WordReply submit_word(const std::string& player_id, const std::string& word,
                        const std::optional<std::string>& category) override;

  /// @copydoc Game::submit_votes
  /// The ballot is `{"targetPlayerId": …}`: who the player thinks is the agent.
  GameReply submit_votes(const std::string& player_id,
                         const nlohmann::ordered_json& votes) override;

  /// @copydoc Game::update_settings
  /// Only between rounds: `winningScore`, a whole number from 1 to 50.
  std::optional<GameReply> update_settings(const nlohmann::ordered_json& settings) override;

  /// @copydoc Game::end_game
  /// Back to the lobby with no points; refused before the first round.
  std::optional<GameReply> end_game() override;

  /// @copydoc Game::get_olympics_result
  /// Once someone has won, every player with a total is on it.
  [[nodiscard]] std::optional<OlympicsResult> get_olympics_result() const override;

 protected:
  /**
   * @brief An engine in the lobby.
   * @param context What it reaches.
   * @param used_words_key The session's key for the secret words used, such as
   * `undercoveragent:used-words`.
   */
  UndercoverEngine(GameContext context, std::string used_words_key);

  /**
   * @brief What the game reaches.
   * @return Its context.
   */
  [[nodiscard]] const GameContext& context() const;

  /**
   * @brief The match.
   * @return It.
   */
  [[nodiscard]] const UndercoverMatch& match() const;

  /**
   * @brief Whether a word is the secret word, in any case.
   * @param word The word.
   * @return True when it is.
   */
  [[nodiscard]] bool is_secret_word(const std::string& word) const;

  /**
   * @brief Ends the round on a clue that gives away the secret word, and says the state
   * changed.
   * @param revealer_id Who gave it.
   */
  void finish_on_secret_word(const std::string& revealer_id);

  /// Starts the vote once every clue is in, and says the state changed.
  void move_to_voting();

  /// Hook: the clues begin, every participant being ready. The engine then says the state
  /// changed.
  virtual void begin_clues() = 0;

  /**
   * @brief Hook: a clue, while clues are given.
   * @param player_id Who gave it.
   * @param word The clue, trimmed and not empty, as the route ensures.
   * @return Accepted, or why not.
   */
  virtual WordReply submit_clue(const std::string& player_id, const std::string& word) = 0;

  /**
   * @brief Hook: who still has to give a clue.
   * @return Their IDs.
   */
  [[nodiscard]] virtual std::vector<std::string> waiting_on_clues() const = 0;

  /// Hook: forgets the clues, as a new round starts or the game ends.
  virtual void clear_clues() = 0;

  /**
   * @brief Hook: shows the clues in the match everyone sees.
   * @param shown The match, to which the game adds its clues.
   */
  virtual void show_clues(UndercoverMatchState& shown) const = 0;

 private:
  /**
   * @brief The match, as everyone sees it.
   * @return It.
   */
  [[nodiscard]] UndercoverMatchState match_state() const;

  /**
   * @brief `REVEAL` or `READY`, from a participant.
   * @param player_id The player.
   * @param word The command.
   * @return Done, or why not.
   */
  WordReply handle_reveal_phase(const std::string& player_id, const std::string& word);

  /**
   * @brief The agent's guess at the secret word, once voted out.
   * @param player_id Who guessed.
   * @param word The guess.
   * @return Done, or `not_undercover`.
   */
  WordReply handle_guessing_phase(const std::string& player_id, const std::string& word);

  /// Counts the vote once everyone has voted: a new vote after a tie, else the round goes on
  /// to the agent's guess or is scored.
  void process_vote_results();

  /**
   * @brief Takes the scored round's result, finishing the game once someone has won.
   * @param outcome The round's result.
   */
  void apply_outcome(RoundOutcome outcome);

  /**
   * @brief Scores a round ended on the vote, and says the state changed.
   * @param agent_guessed_correctly Whether the agent, voted out, guessed the word; nullopt when
   * the vote put out a civilian.
   */
  void resolve_round(std::optional<bool> agent_guessed_correctly);

  GameContext context_;
  std::string used_words_key_;
  UndercoverMatch match_;
  UndercoverScores scores_;
  UndercoverScores round_points_;
  std::vector<std::string> winner_ids_;
  int winning_score_;
};

}  // namespace lancade
