// Last Word Standing: players take turns giving a word in the category, on a letter dealt each
// turn, and everyone else votes on it. Run out of time or be voted down twice and you're out.
#pragma once

#include <chrono>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <nlohmann/json.hpp>
#include <optional>
#include <set>
#include <string>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/stores/category-manager.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {

/// `LastWordStandingMatchState['state']`: where the match is.
enum class LastWordStandingPhase : std::uint8_t { idle, active, voting, finished, revival_ready };

/// `UsedWord`: a word and who gave it. The pending word has the same shape.
struct UsedWord {
  std::string word;
  std::string player_id;
};

/// `LastOutcome`: what became of the last turn.
struct LastOutcome {
  std::string player_id;
  /// The word; nullopt for a turn that ran out.
  std::optional<std::string> word = std::nullopt;
  /// `accepted`, `rejected` or `timeout`.
  std::string outcome;
  /// Whether it was the player's last chance.
  bool last_chance = false;
};

/// `VotesInfo`: the vote on the pending word.
struct VotesInfo {
  /// Who has voted, in the order they voted.
  std::vector<std::string> submitted_ids;
  std::size_t reject_count = 0;
  std::size_t accept_count = 0;
  std::size_t total_eligible = 0;
  std::optional<std::int64_t> vote_ends_at = std::nullopt;
};

/// `LastWordStandingRevival`: the players brought back when the last one left goes out.
struct LastWordStandingRevival {
  int id = 0;
  /// The number of the word they play on: one more than the score they're tied on.
  int word_number = 0;
  std::vector<std::string> revived_player_ids;
};

/// `LastWordStandingMatchState`: the match, as everyone sees it.
struct LastWordStandingMatchState {
  int id = 0;
  LastWordStandingPhase state = LastWordStandingPhase::idle;
  std::optional<std::string> category = std::nullopt;
  /// How long each turn, and each vote, lasts.
  std::optional<std::int64_t> time_limit_ms = std::nullopt;
  /// The players in turn order, shuffled as the match starts.
  std::vector<std::string> order;
  /// The players still in, in the order they joined the match or came back to it.
  std::vector<std::string> active_player_ids;
  /// The players out, in the order they went out.
  std::vector<std::string> eliminated_player_ids;
  std::optional<std::string> current_player_id = std::nullopt;
  std::optional<std::string> current_letter = std::nullopt;
  /// Whether the turn is the player's last chance, after their word was rejected.
  bool last_chance = false;
  std::optional<std::int64_t> turn_started_at = std::nullopt;
  std::optional<std::int64_t> turn_ends_at = std::nullopt;
  /// The word being voted on.
  std::optional<UsedWord> pending_word = std::nullopt;
  /// The vote, only while voting.
  std::optional<VotesInfo> votes = std::nullopt;
  /// The words accepted this match, in order.
  std::vector<UsedWord> used_words;
  std::optional<LastOutcome> last_outcome = std::nullopt;
  /// Each player's accepted words, by ID, in the match's order.
  nlohmann::ordered_map<std::string, int> scores;
  std::optional<std::string> winner_id = std::nullopt;
  std::vector<std::string> winner_ids;
  std::vector<std::string> winner_names;
  std::optional<LastWordStandingRevival> last_revival = std::nullopt;
  /// The revived players who have said they're ready, in the order they did.
  std::vector<std::string> revival_ready_player_ids;
};

/// The match as the game keeps it (`Match`): what everyone sees, whose `votes` and
/// `winner_names` are filled in as the state is sent, and what only the game reads.
struct LastWordStandingMatch : LastWordStandingMatchState {
  /// Where the current player is in the order.
  std::size_t current_index = 0;
  /// Each vote on the pending word, by voter, in the order cast: true to reject it.
  nlohmann::ordered_map<std::string, bool> votes_by_player;
  std::int64_t vote_ends_at = 0;
  /// The words played this match, uppercased.
  std::set<std::string, std::less<>> used_word_keys;
};

/**
 * @brief Writes a word as JSON.
 * @param json Where.
 * @param word The word.
 */
void to_json(nlohmann::ordered_json& json, const UsedWord& word);

/// @copydoc to_json(nlohmann::ordered_json&, const UsedWord&)
void to_json(nlohmann::ordered_json& json, const LastOutcome& outcome);

/// @copydoc to_json(nlohmann::ordered_json&, const UsedWord&)
void to_json(nlohmann::ordered_json& json, const VotesInfo& votes);

/// @copydoc to_json(nlohmann::ordered_json&, const UsedWord&)
void to_json(nlohmann::ordered_json& json, const LastWordStandingRevival& revival);

/// @copydoc to_json(nlohmann::ordered_json&, const UsedWord&)
void to_json(nlohmann::ordered_json& json, const LastWordStandingMatchState& match);

/// Last Word Standing: one match, in the category chosen, played in turns in a shuffled order.
/// Each turn deals a letter; the player gives a word on it before time runs out, and everyone
/// else in the match, out or not, votes on it for as long. A word accepted scores a point; one
/// rejected gives a last chance in half the time, and a second rejection or running out of
/// time puts the player out. The last player left wins once strictly ahead, or by having a word
/// accepted; if they go out instead, everyone tied on their score comes back once each says
/// `READY`. With No repeat words on, a word accepted in an earlier game is refused.
class LastWordStandingGame final : public Game {
 public:
  /**
   * @brief A game in the lobby, on the session's first category.
   * @param context What it reaches.
   */
  explicit LastWordStandingGame(GameContext context);

  /// @copydoc Game::get_state
  [[nodiscard]] nlohmann::ordered_json get_state() const override;

  /// @copydoc Game::get_lifecycle_stage
  [[nodiscard]] LifecycleStage get_lifecycle_stage() const override;

  /// @copydoc Game::join_player
  /// Players join between matches: a match plays those there as it starts.
  JoinPlayerResult join_player(const JoinPlayerPayload& payload) override;

  /// @copydoc Game::get_waiting_on
  /// Turns and votes have their timers, so only revived players who haven't said they're ready.
  [[nodiscard]] std::vector<std::string> get_waiting_on() const override;

  /// @copydoc Game::remove_player
  /// Play carries on without them; if they were a revived player not ready, it resumes once
  /// every other revived player is, and ends with no winner if none is left.
  bool remove_player(const std::string& player_id) override;

  /// @copydoc Game::start_round
  /// Starts a match with the players there, shuffled, on the chosen category; refused while one
  /// is played. The host starts one only with 2 or more players and a positive duration, so
  /// Node's `invalid_duration` and `no_players`, and a solo match won at once, never come.
  StartRoundResult start_round(std::chrono::milliseconds duration) override;

  /// @copydoc Game::submit_word
  /// The current player's word, refused unless it starts with the turn's letter and is new to
  /// the match, then put to the vote; `READY` from a revived player while they're brought back.
  /// The current player of a turn is always still in, so Node's `eliminated` never comes.
  WordReply submit_word(const std::string& player_id, const std::string& word,
                        const std::optional<std::string>& category) override;

  /// @copydoc Game::submit_votes
  /// `accept` or `reject`, given as is or as `decision`, from anyone in the match but the
  /// word's player. Once all have voted, the word is rejected by half or more of them.
  GameReply submit_votes(const std::string& player_id,
                         const nlohmann::ordered_json& votes) override;

  /// @copydoc Game::select_category
  std::optional<CategoryReply> select_category(const std::string& category) override;

  /// @copydoc Game::select_random_category
  std::optional<CategoryReply> select_random_category() override;

  /// @copydoc Game::add_category
  std::optional<CategoryReply> add_category(const std::string& category) override;

  /// @copydoc Game::end_game
  /// Back in the lobby, refused when no match is played (`not_active`).
  std::optional<GameReply> end_game() override;

  /// @copydoc Game::get_olympics_result
  /// Each player's score, once a match has a winner. Ejecting a player takes them out of the
  /// order, so the player store has a name for everyone in it.
  [[nodiscard]] std::optional<OlympicsResult> get_olympics_result() const override;

 private:
  /**
   * @brief How long a turn, and a vote, lasts: the match's time limit, which every match
   * started has.
   * @return It.
   */
  [[nodiscard]] std::chrono::milliseconds turn_length() const;

  /**
   * @brief Whether the category may change now: not during a turn or a vote.
   * @return True when it may.
   */
  [[nodiscard]] bool can_change() const;

  /**
   * @brief Everyone in the match who votes on the pending word: all but its player.
   * @return Their IDs, in the order.
   */
  [[nodiscard]] std::vector<std::string> eligible_voters() const;

  /**
   * @brief A player's score.
   * @param player_id The player.
   * @return It, or 0 for a player without one.
   */
  [[nodiscard]] int score_of(const std::string& player_id) const;

  /**
   * @brief Ends the match.
   * @param winner_ids Who won; none when everyone went out.
   */
  void finish_match(std::vector<std::string> winner_ids);

  /**
   * @brief Ends the match when the last player left is strictly ahead of everyone out.
   * @return True when it ended.
   */
  bool finish_if_strictly_ahead();

  /**
   * @brief A revived player says they're ready; play resumes once every revived player has.
   * @param player_id The player.
   * @return Done, or `not_revived` or `already_ready`.
   */
  WordReply ready_for_revival(const std::string& player_id);

  /**
   * @brief Starts a turn: a new letter, and the turn's timer.
   * @param duration How long the turn lasts.
   */
  void start_turn(std::chrono::milliseconds duration);

  /// Moves to the next player still in, after the current one, for a new turn.
  void advance_to_next_player();

  /**
   * @brief Puts the current player out. When they were the last one in, everyone tied on their
   * score comes back; otherwise play moves on, unless the last one left is now strictly ahead.
   * @param outcome `timeout` or `rejected`.
   */
  void eliminate_current(std::string outcome);

  /// The turn has run out: the player is out.
  void time_out();

  /// Settles the vote once its time runs out, on the votes cast: with none, the word stands.
  void time_out_vote();

  /**
   * @brief Settles the vote: rejected by half or more of the votes counted.
   * @param out_of How many votes count: everyone eligible, or the votes cast.
   */
  void settle_vote(std::size_t out_of);

  /**
   * @brief Scores the pending word and moves on, or ends the match if its player is the last
   * one in.
   * @param word The word.
   */
  void accept_word(const UsedWord& word);

  /**
   * @brief Rejects the pending word: a last chance in half the time, or out after one.
   * @param word The word.
   */
  void reject_word(const UsedWord& word);

  GameContext context_;
  CategoryManager category_manager_;
  LastWordStandingMatch match_;
  Timer turn_timer_;
  Timer vote_timer_;
  int next_revival_id_ = 1;
};

}  // namespace lancade
