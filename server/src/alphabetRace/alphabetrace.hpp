// Alphabet Race: the players race through the 26 letters in a shuffled order, one at a time. The
// first word on the letter that the others accept takes it, and the most letters wins.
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

/// `AlphabetRaceMatchState['state']`: where the race is.
enum class AlphabetRacePhase : std::uint8_t { idle, racing, voting, finished };

/// `AlphabetRaceMatchState`: the race, as everyone sees it.
struct AlphabetRaceMatchState {
  int id = 0;
  AlphabetRacePhase state = AlphabetRacePhase::idle;
  std::optional<std::string> category = std::nullopt;
  /// The 26 letters, in the order they're raced; none before the first race.
  std::vector<std::string> letter_sequence;
  std::size_t current_letter_index = 0;
  std::optional<std::string> current_letter = std::nullopt;
  /// The word being voted on, and who sent it.
  std::optional<std::string> submitted_word = std::nullopt;
  std::optional<std::string> submitted_by = std::nullopt;
  std::optional<std::string> submitted_by_name = std::nullopt;
  /// How long each vote lasts: the race's duration.
  std::int64_t vote_timeout_ms = 10000;
  std::optional<std::int64_t> vote_ends_at = std::nullopt;
  std::size_t votes_accept = 0;
  std::size_t votes_reject = 0;
  /// Who has voted on the word, in the order they voted.
  std::vector<std::string> voted_player_ids;
  /// How many vote on the word: everyone racing but its player, while voting.
  std::size_t eligible_voter_count = 0;
  /// Each player's letters taken, by ID, in the race's order.
  nlohmann::ordered_map<std::string, int> scores;
  /// The players who may not send a word on this letter, having had one rejected.
  std::vector<std::string> ineligible_player_ids;
  /// How many letters have been taken or skipped.
  std::size_t completed_count = 0;
  /// Everyone racing: the players there as the race started, in the order they joined.
  std::vector<std::string> participants;
  std::vector<std::string> winner_ids;
  std::vector<std::string> winner_names;
};

/// The race as the game keeps it (`Match`): what everyone sees, whose letter, submitter's name,
/// votes and penalties are filled in as the state is sent, and what only the game reads.
struct AlphabetRaceMatch : AlphabetRaceMatchState {
  /// Each vote on the word, by voter, in the order cast: true to reject it.
  nlohmann::ordered_map<std::string, bool> votes_by_player;
  /// The players with a word rejected on this letter. Node counts each penalty down per letter
  /// from 1, so it lasts the rest of the letter.
  std::set<std::string, std::less<>> penalized;
};

/**
 * @brief Writes the race as JSON.
 * @param json Where.
 * @param match The race.
 */
void to_json(nlohmann::ordered_json& json, const AlphabetRaceMatchState& match);

/// Alphabet Race: one race through the 26 letters, shuffled, in the category chosen. The first
/// word that starts with the letter goes to a vote of everyone else racing, until all have voted
/// or the race's duration runs out; half or more of the votes cast reject it, and none accept it.
/// An accepted word scores a point and moves on to the next letter; a rejected one bars its
/// player from the rest of the letter, unless that would leave one player able to send a word.
/// The Game Master can skip a letter. With No repeat words on, a word accepted in an earlier
/// game is refused.
class AlphabetRaceGame final : public Game {
 public:
  /**
   * @brief A game in the lobby, on the session's first category.
   * @param context What it reaches.
   */
  explicit AlphabetRaceGame(GameContext context);

  /// @copydoc Game::get_state
  [[nodiscard]] nlohmann::ordered_json get_state() const override;

  /// @copydoc Game::get_lifecycle_stage
  [[nodiscard]] LifecycleStage get_lifecycle_stage() const override;

  /// @copydoc Game::join_player
  /// Players join between races: a race is played by those there as it starts.
  JoinPlayerResult join_player(const JoinPlayerPayload& payload) override;

  /// @copydoc Game::get_waiting_on
  /// Nobody: votes time out, and the Game Master can skip a letter.
  [[nodiscard]] std::vector<std::string> get_waiting_on() const override;

  /// @copydoc Game::remove_player
  /// Nothing to drop: each race starts from the players there, and as the game waits on nobody,
  /// nobody is ejected from one.
  bool remove_player(const std::string& player_id) override;

  /// @copydoc Game::start_round
  /// Starts a race with the players there, on the letters shuffled and the chosen category;
  /// refused while one is on. The host starts one only with 2 or more players and a positive
  /// duration, so Node's `invalid_duration` and `no_players`, and a word with nobody to vote
  /// on it, never come.
  StartRoundResult start_round(std::chrono::milliseconds duration) override;

  /// @copydoc Game::submit_word
  /// A racing player's word, refused unless it starts with the letter, then put to the vote.
  /// A race always has a letter, so Node's `no_letter` never comes.
  WordReply submit_word(const std::string& player_id, const std::string& word,
                        const std::optional<std::string>& category) override;

  /// @copydoc Game::submit_votes
  /// `accept` or `reject`, given as is or as `decision`, from anyone racing but the word's
  /// player. Once all have voted, the vote is settled. A vote is always on a word, so Node's
  /// `no_word` never comes.
  GameReply submit_votes(const std::string& player_id,
                         const nlohmann::ordered_json& votes) override;

  /// @copydoc Game::select_category
  std::optional<CategoryReply> select_category(const std::string& category) override;

  /// @copydoc Game::select_random_category
  std::optional<CategoryReply> select_random_category() override;

  /// @copydoc Game::add_category
  std::optional<CategoryReply> add_category(const std::string& category) override;

  /// @copydoc Game::end_game
  /// Back in the lobby, refused when no race is on (`not_active`).
  std::optional<GameReply> end_game() override;

  /// @copydoc Game::handle_action
  /// `skipLetter` moves on to the next letter, scoring nothing (`not_active` outside a race).
  std::optional<GameReply> handle_action(const std::string& player_id,
                                         const nlohmann::ordered_json& action) override;

  /// @copydoc Game::get_olympics_result
  /// Each player's score, once the race is finished. Nobody is ejected from a race, so the
  /// player store has a name for everyone in it as the host asks, when the race finishes.
  [[nodiscard]] std::optional<OlympicsResult> get_olympics_result() const override;

 private:
  /**
   * @brief Whether the category may change now: not during a race.
   * @return True when it may.
   */
  [[nodiscard]] bool can_change() const;

  /**
   * @brief Everyone racing who votes on the word: all but its player, penalized or not.
   * @return Their IDs, in the race's order.
   */
  [[nodiscard]] std::vector<std::string> eligible_voters() const;

  /// Clears the word, its votes and its timer.
  void clear_submission();

  /// Moves on to the next letter, with no penalties, or finishes the race after the 26th.
  void advance_to_next_letter();

  /// Finishes the race: everyone on the top score wins.
  void finish_race();

  /// Settles the vote on the votes cast: rejected by half or more, accepted with none.
  void settle_vote();

  /// Scores the word and moves on to the next letter.
  void accept_word();

  /// Bars the word's player from the rest of the letter, and the race goes on. Once only one
  /// player could send a word, every penalty is lifted.
  void reject_word();

  GameContext context_;
  CategoryManager category_manager_;
  AlphabetRaceMatch match_;
  Timer vote_timer_;
};

}  // namespace lancade
