// The Category Clash engine: one timed round in which players give words, then vote out the
// dodgy ones. Quick Fire, Multicat and Nine Dash are built on it.
#pragma once

#include <chrono>
#include <cstdint>
#include <map>
#include <memory>
#include <nlohmann/json.hpp>
#include <optional>
#include <set>
#include <string>
#include <string_view>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/stores/category-manager.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/stores/session-store.hpp"
#include "shared/types.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {

/// `CategoryClashRoundState['state']`: where the round is.
enum class CategoryClashPhase : std::uint8_t { idle, active, voting, results };

/// `WordEntry` (shared/src/types.ts): an accepted word as the state lists it. While voting,
/// the anonymous words (`AnonymousWordEntry`) have the same shape.
struct WordEntry {
  std::string id;
  std::string word;
  std::string category;
};

/// `WordsByPlayerEntry`: one player's accepted words.
struct WordsByPlayerEntry {
  std::string player_id;
  std::string player_name;
  std::vector<WordEntry> words;
};

/// `PlayerWordResult['status']`: what became of a word.
enum class PlayerWordStatus : std::uint8_t { accepted, voted_out, rejected };

/// `PlayerWordResult`: one word a player gave, in their results.
struct PlayerWordResult {
  std::string word;
  /// Its category; nullopt in a game without categories.
  std::optional<std::string> category = std::nullopt;
  PlayerWordStatus status = PlayerWordStatus::accepted;
  /// Who already had the word, for a word refused as a duplicate.
  std::optional<std::string> blocked_by_name = std::nullopt;
  std::vector<std::string> downvoted_by_names;
};

/// `PlayerResult`: one player's results.
struct PlayerResult {
  std::string name;
  int total_submitted = 0;
  int rejected = 0;
  int voted_out = 0;
  int final_score = 0;
  std::vector<PlayerWordResult> words;
};

/// Each player's results, by ID, in the order the players joined the round.
using PlayerResults = nlohmann::ordered_map<std::string, PlayerResult>;

/// `CategoryClashRoundState`: the round, as everyone sees it.
struct CategoryClashRoundState {
  std::int64_t id = 0;
  CategoryClashPhase state = CategoryClashPhase::idle;
  std::optional<std::string> letter = std::nullopt;
  /// Nine Dash's letter tiles; written as `null` for the other games.
  std::optional<std::vector<std::string>> letters = std::nullopt;
  std::optional<std::string> category = std::nullopt;
  std::vector<std::string> categories;
  std::optional<std::int64_t> duration_ms = std::nullopt;
  std::optional<std::int64_t> started_at = std::nullopt;
  std::optional<std::int64_t> ends_at = std::nullopt;
  std::vector<std::string> participants;
  /// Each player's points from their accepted words, by ID, in the order they first scored.
  nlohmann::ordered_map<std::string, int> scores_by_player;
  std::vector<WordsByPlayerEntry> words_by_player;
  /// Every accepted word in the order given, without who gave it; only while voting.
  std::optional<std::vector<WordEntry>> anonymous_words = std::nullopt;
  std::vector<std::string> votes_submitted_ids;
  /// Only once the round has its results.
  std::optional<PlayerResults> results_by_player = std::nullopt;
  std::vector<std::string> winner_ids;
  std::vector<std::string> winner_names;
};

/// `WordEntry` in categoryclash-engine.ts: a word accepted this round, as the engine keeps it.
struct AcceptedWord {
  std::string id;
  /// The word as given, trimmed.
  std::string word;
  /// The word uppercased, by which duplicates are found.
  std::string key;
  std::string player_id;
  /// Its category; empty in a game without categories.
  std::string category;
  /// Who voted it out, in the order they voted.
  std::vector<std::string> downvoted_by;
  bool voted_out = false;
  std::vector<std::string> downvoter_names;
};

/// `Submission['status']`: what became of a word when it was given.
enum class SubmissionStatus : std::uint8_t { accepted, invalid, duplicate };

/// `Submission`: a word a player gave, accepted or not.
struct Submission {
  std::string word;
  /// Its category; empty in a game without categories.
  std::string category;
  SubmissionStatus status = SubmissionStatus::accepted;
  /// An accepted word's ID.
  std::optional<std::string> word_id = std::nullopt;
  /// For a duplicate: who already had the word.
  std::optional<std::string> blocked_by_player_id = std::nullopt;
};

/// `Round`: the round as the engine keeps it.
struct CategoryClashRound {
  std::int64_t id = 0;
  CategoryClashPhase state = CategoryClashPhase::idle;
  std::optional<std::string> letter = std::nullopt;
  std::optional<std::vector<std::string>> letters = std::nullopt;
  std::optional<std::string> category = std::nullopt;
  std::vector<std::string> categories;
  std::optional<std::int64_t> duration_ms = std::nullopt;
  std::optional<std::int64_t> started_at = std::nullopt;
  std::optional<std::int64_t> ends_at = std::nullopt;
  std::vector<std::string> participants;
  /// The words accepted, in the order given.
  std::vector<AcceptedWord> accepted_words;
  /// Every word each player gave, accepted or not.
  std::map<std::string, std::vector<Submission>, std::less<>> submissions_by_player;
  /// Who has voted, in the order they voted (`votesByPlayer`'s keys).
  std::vector<std::string> voter_ids;
  std::optional<PlayerResults> results_by_player = std::nullopt;
  std::vector<std::string> winner_ids;
  std::vector<std::string> winner_names;
  std::set<std::string, std::less<>> finished_by_player;
};

/// `RoundData`: what a round is played on.
struct RoundData {
  std::optional<std::string> letter = std::nullopt;
  std::optional<std::vector<std::string>> letters = std::nullopt;
};

/// Creates a game's category manager, given the context and what the manager is told.
using CategoryManagerFactory = std::unique_ptr<AnyCategoryManager> (*)(
    const GameContext& context, CategoryManagerOptions options);

/**
 * @brief Writes a word as JSON.
 * @param json Where.
 * @param word The word.
 */
void to_json(nlohmann::ordered_json& json, const WordEntry& word);

/// @copydoc to_json(nlohmann::ordered_json&, const WordEntry&)
void to_json(nlohmann::ordered_json& json, const WordsByPlayerEntry& entry);

/// @copydoc to_json(nlohmann::ordered_json&, const WordEntry&)
void to_json(nlohmann::ordered_json& json, const PlayerWordResult& result);

/// @copydoc to_json(nlohmann::ordered_json&, const WordEntry&)
void to_json(nlohmann::ordered_json& json, const PlayerResult& result);

/// @copydoc to_json(nlohmann::ordered_json&, const WordEntry&)
void to_json(nlohmann::ordered_json& json, const CategoryClashRoundState& round);

/**
 * @brief No repeat words: refuses a word used in a previous game, unless the session allows
 * reused words.
 * @param session The session.
 * @param key The word, in any case.
 * @return `used_in_previous_game`, or nullopt to accept it.
 */
[[nodiscard]] std::optional<WordReply> refuse_if_used_before(const Session& session,
                                                             std::string_view key);

/**
 * @brief No repeat words: remembers a word accepted this game, so later games can refuse it.
 * @param session The session.
 * @param word The word.
 */
void remember_used_word(Session& session, std::string_view word);

/**
 * @brief No repeat words: forgets a word remembered this game, such as one a player replaced.
 * @param session The session.
 * @param word The word, in any case.
 */
void forget_used_word(Session& session, std::string_view word);

/// The Category Clash engine (`createCategoryClashEngine`): a timed round in which players give
/// words starting with the round's letter, then everyone who gave a word votes; a word half the
/// voters vote out scores nothing, and the highest score wins. A game derives from it, giving
/// its category manager, and overrides the hooks that are Node's strategy and options.
class CategoryClashEngine : public Game {
 public:
  /// @copydoc Game::get_state
  [[nodiscard]] nlohmann::ordered_json get_state() const override;

  /// @copydoc Game::get_lifecycle_stage
  [[nodiscard]] LifecycleStage get_lifecycle_stage() const override;

  /// @copydoc Game::join_player
  /// A player joining during play is in the round.
  JoinPlayerResult join_player(const JoinPlayerPayload& payload) override;

  /// @copydoc Game::get_waiting_on
  /// While voting, those who gave a word and haven't voted; the round clock moves everyone else.
  [[nodiscard]] std::vector<std::string> get_waiting_on() const override;

  /// @copydoc Game::remove_player
  /// Their words still count for spotting duplicates, but they get no result.
  bool remove_player(const std::string& player_id) override;

  /// @copydoc Game::start_round
  /// The vote starts once the round's length and the client grace have passed, or once every
  /// player has finished.
  StartRoundResult start_round(std::chrono::milliseconds duration) override;

  /// @copydoc Game::submit_word
  WordReply submit_word(const std::string& player_id, const std::string& word,
                        const std::optional<std::string>& category) override;

  /// @copydoc Game::submit_votes
  /// The ballot is the IDs of the words voted out; anything but a list votes none out.
  GameReply submit_votes(const std::string& player_id,
                         const nlohmann::ordered_json& votes) override;

  /// @copydoc Game::finish_round
  std::optional<GameReply> finish_round(const std::string& player_id,
                                        std::int64_t round_id) override;

  /// @copydoc Game::select_category
  std::optional<CategoryReply> select_category(const std::string& category) override;

  /// @copydoc Game::select_random_category
  std::optional<CategoryReply> select_random_category() override;

  /// @copydoc Game::select_categories
  std::optional<CategoriesReply> select_categories(
      const std::vector<std::string>& categories) override;

  /// @copydoc Game::select_random_categories
  std::optional<CategoriesReply> select_random_categories(std::optional<double> count) override;

  /// @copydoc Game::add_category
  std::optional<CategoryReply> add_category(const std::string& category) override;

  /// @copydoc Game::end_game
  /// Back to the lobby, with the round's ID back to 0; refused outside a round.
  std::optional<GameReply> end_game() override;

  /// @copydoc Game::get_olympics_result
  /// Every player with a result is on it, by final score.
  [[nodiscard]] std::optional<OlympicsResult> get_olympics_result() const override;

 protected:
  /**
   * @brief An engine in the lobby.
   * @param context What it reaches.
   * @param make_category_manager Creates its category manager.
   * @param categoryless True for a game without categories: its rounds have none, and its
   * words are kept without one.
   */
  CategoryClashEngine(GameContext context, CategoryManagerFactory make_category_manager,
                      bool categoryless = false);

  /**
   * @brief What the game reaches.
   * @return Its context.
   */
  [[nodiscard]] const GameContext& context() const;

  /**
   * @brief Strategy: checks a new word before it is accepted, once it has passed the round's
   * rule and isn't another player's.
   * @param round The round.
   * @param player_id Who gave it.
   * @param key The word, uppercased.
   * @param category Its category.
   * @param existing_word The same word, given earlier this round, if it was.
   * @return Why it is refused, or nullopt to accept it.
   */
  [[nodiscard]] virtual std::optional<WordReply> validate_submission(
      const CategoryClashRound& round, const std::string& player_id, const std::string& key,
      const std::string& category, const AcceptedWord* existing_word) const = 0;

  /**
   * @brief Strategy: makes room for a word about to be accepted, such as Multicat's replacing
   * a player's word for the category. Words accumulate unless overridden.
   * @param round The round.
   * @param player_id Who gave it.
   * @param category Its category.
   */
  virtual void prepare_for_new_word(CategoryClashRound& round, const std::string& player_id,
                                    const std::string& category);

  /**
   * @brief What a round is played on: a random letter unless overridden.
   * @return It.
   */
  virtual RoundData generate_round_data();

  /**
   * @brief The round's rule for a word: it must start with the round's letter, unless
   * overridden.
   * @param round The round.
   * @param key The word, uppercased.
   * @param raw_word The word as given, trimmed.
   * @return Why it is refused, or nullopt to go on.
   */
  [[nodiscard]] virtual std::optional<WordReply> validate_active_word(
      const CategoryClashRound& round, const std::string& key, const std::string& raw_word) const;

  /**
   * @brief A word's points: one unless overridden.
   * @param word The word.
   * @return Them.
   */
  [[nodiscard]] virtual int score_word(const AcceptedWord& word) const;

 private:
  /**
   * @brief Whether the categories may change now: not during play or the vote.
   * @return True between rounds.
   */
  [[nodiscard]] bool can_change() const;

  /**
   * @brief Counts a player in the round, while it is in play.
   * @param player_id The player.
   */
  void ensure_participant(const std::string& player_id);

  /**
   * @brief The round as everyone sees it.
   * @return It.
   */
  [[nodiscard]] CategoryClashRoundState round_state() const;

  /**
   * @brief Each player's accepted words, by player name.
   * @return Them.
   */
  [[nodiscard]] std::vector<WordsByPlayerEntry> build_words_by_player() const;

  /**
   * @brief The players who may vote: those in the round who gave a word.
   * @return Their IDs, in the round's order.
   */
  [[nodiscard]] std::vector<std::string> get_active_participants() const;

  /// Starts the vote once play is over, going straight to the results if nobody gave a word.
  /// Only a round in play gets here: its timer goes with it.
  void move_to_voting();

  /**
   * @brief Keeps a word a player gave, accepted or not, and says the state changed.
   * @param player_id The player.
   * @param submission The word.
   */
  void store_submission(const std::string& player_id, Submission submission);

  /**
   * @brief Refuses a word another player has, or one the player gave again, keeping it.
   * @param player_id Who gave it.
   * @param submission The word and its category.
   * @param holder Who has it.
   * @return `duplicate`, naming who has it.
   */
  WordReply refuse_as_duplicate(const std::string& player_id, Submission submission,
                                const std::string& holder);

  /**
   * @brief Accepts a word that has passed every check.
   * @param player_id Who gave it.
   * @param raw_word The word, trimmed.
   * @param key The word, uppercased.
   * @param category Its category.
   */
  void accept_word(const std::string& player_id, const std::string& raw_word,
                   const std::string& key, const std::string& category);

  /**
   * @brief A player's results from the words they gave.
   * @param player_id The player, who gave at least one.
   * @return Them.
   */
  [[nodiscard]] PlayerResult result_of(const std::string& player_id) const;

  /// Counts the votes and gives the round its results and winners. Only a round in the vote
  /// gets here.
  void finalize_results();

  GameContext context_;
  bool categoryless_;
  CategoryClashRound round_;
  std::unique_ptr<AnyCategoryManager> category_manager_;
  /// Starts the vote when the round's time and the client grace are up.
  Timer round_end_timer_;
};

}  // namespace lancade
