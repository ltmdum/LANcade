// Mind Match: everyone fills in the same blank, and scores for matching exactly one other player.
#pragma once

#include <chrono>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <nlohmann/json.hpp>
#include <optional>
#include <set>
#include <string>
#include <string_view>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"

namespace lancade {

/// `MindMatchPrompt['blankPosition']`: whether the blank goes before or after the prompt's word.
enum class MindMatchBlank : std::uint8_t { before, after };

/// `MindMatchPrompt`: a word beside a blank, such as `body` with the blank before it.
struct MindMatchPrompt {
  int id = 0;
  /// The word, built in, so it lasts as long as the program.
  std::string_view text;
  MindMatchBlank blank_position = MindMatchBlank::before;
};

/// `MindMatchRoundState['state']`: where the round is.
enum class MindMatchRoundStep : std::uint8_t {
  idle,
  submitting,
  claiming,
  voting,
  voting_results,
  results
};

/// A vote on a claim.
enum class MindMatchVote : std::uint8_t { accept, reject };

/// Each player's word, by ID, in the order they first sent one.
using MindMatchWords = nlohmann::ordered_map<std::string, std::string>;

/// Each player's score, by ID.
using MindMatchScores = nlohmann::ordered_map<std::string, int>;

/// `MindMatchSubmission`: a player's word, shown once the words are in.
struct MindMatchSubmission {
  std::string player_id;
  std::string player_name;
  std::string word;
};

/// `MindMatchClaim`: a claim that two words mean the same, so their players match, put to
/// everyone's vote. Node always sends `involvedPlayers` and never `abandonedMutual`, so they are
/// written and left out as Node does.
struct MindMatchClaim {
  std::string claimant_id;
  std::string claimant_name;
  std::string claimant_word;
  std::string target_word;
  std::vector<std::string> target_player_ids;
  nlohmann::ordered_map<std::string, MindMatchVote> votes;
  bool resolved = false;
  bool accepted = false;
  /// Always false: a claim each way between two words is one claim.
  bool is_mutual = false;
  /// Every player of both words, and their word as sent.
  MindMatchWords involved_players;
};

/// `MindMatchWordGroup`: the players who gave one word, and what each scores for it.
struct MindMatchWordGroup {
  std::string word;
  std::vector<std::string> player_ids;
  std::vector<std::string> player_names;
  int points = 0;
};

/// `MindMatchRoundResult`: the round's words, most points first, and each player's points.
struct MindMatchRoundResult {
  std::vector<MindMatchWordGroup> groups;
  MindMatchScores score_changes;
};

/// `MindMatchRoundState`: the round as everyone sees it. Rounds are untimed, so `durationMs` and
/// `endsAt` are always null.
struct MindMatchRoundState {
  std::int64_t id = 0;
  MindMatchRoundStep state = MindMatchRoundStep::idle;
  std::optional<MindMatchPrompt> prompt = std::nullopt;
  /// The words, once they are all in.
  std::vector<MindMatchSubmission> submissions;
  std::vector<std::string> submitted_player_ids;
  std::optional<std::int64_t> started_at = std::nullopt;
  /// For each player whose word is like other words, those words: the ones they may claim.
  nlohmann::ordered_map<std::string, std::vector<std::string>> claimable_targets;
  std::vector<MindMatchClaim> claims;
  std::size_t current_claim_index = 0;
  std::optional<MindMatchRoundResult> result = std::nullopt;
};

/**
 * @brief Writes a prompt as JSON.
 * @param json Where.
 * @param prompt The prompt.
 */
void to_json(nlohmann::ordered_json& json, const MindMatchPrompt& prompt);

/// @copydoc to_json(nlohmann::ordered_json&, const MindMatchPrompt&)
void to_json(nlohmann::ordered_json& json, const MindMatchSubmission& submission);

/// @copydoc to_json(nlohmann::ordered_json&, const MindMatchPrompt&)
void to_json(nlohmann::ordered_json& json, const MindMatchClaim& claim);

/// @copydoc to_json(nlohmann::ordered_json&, const MindMatchPrompt&)
void to_json(nlohmann::ordered_json& json, const MindMatchWordGroup& group);

/// @copydoc to_json(nlohmann::ordered_json&, const MindMatchPrompt&)
void to_json(nlohmann::ordered_json& json, const MindMatchRoundResult& result);

/// @copydoc to_json(nlohmann::ordered_json&, const MindMatchPrompt&)
void to_json(nlohmann::ordered_json& json, const MindMatchRoundState& round);

/// A claim sent while claiming (Node's `PendingClaim`), settled once everyone offered one acts.
struct MindMatchPendingClaim {
  std::string claimant_id;
  /// The word claimed, as sent.
  std::string target_word;
};

/// The round as the game holds it (Node's `Round`): the words, by player, whatever the step.
struct MindMatchRound {
  std::int64_t id = 0;
  MindMatchRoundStep state = MindMatchRoundStep::idle;
  std::optional<MindMatchPrompt> prompt = std::nullopt;
  MindMatchWords submissions;
  std::optional<std::int64_t> started_at = std::nullopt;
  std::vector<MindMatchPendingClaim> pending_claims;
  /// The players who have claimed or skipped, or were ejected while claiming, in that order. One
  /// ejected after acting is listed twice, which changes nothing.
  std::vector<std::string> claimed_or_skipped_players;
  nlohmann::ordered_map<std::string, std::vector<std::string>> claimable_targets;
  std::vector<MindMatchClaim> claims;
  std::size_t current_claim_index = 0;
  std::optional<MindMatchRoundResult> result = std::nullopt;
  /// The players who have finished sending words.
  std::set<std::string, std::less<>> finished_by_player;
};

/// Mind Match. Each round shows a word beside a blank, and every player fills it in. A word
/// exactly one other player gave scores 3 each, one three or more gave scores 1 each. A player
/// whose word is like another may claim it; each claim goes to everyone's vote, and an accepted
/// one counts the claimant's word as the other. The highest scorer past the winning score wins;
/// tied, they all do.
class MindMatchGame final : public Game {
 public:
  /**
   * @brief A game in the lobby, which won't repeat the prompts the session has used.
   * @param context What it reaches.
   */
  explicit MindMatchGame(GameContext context);

  /// @copydoc Game::get_state
  [[nodiscard]] nlohmann::ordered_json get_state() const override;

  /// @copydoc Game::get_lifecycle_stage
  [[nodiscard]] LifecycleStage get_lifecycle_stage() const override;

  /// @copydoc Game::join_player
  /// A new player starts on 0.
  JoinPlayerResult join_player(const JoinPlayerPayload& payload) override;

  /// @copydoc Game::get_waiting_on
  /// Players still to send a word, to claim or skip, or to vote on the current claim.
  [[nodiscard]] std::vector<std::string> get_waiting_on() const override;

  /// @copydoc Game::remove_player
  /// A word they sent still counts for the others, but they score nothing; a claim they hadn't
  /// acted on counts as skipped. The game carries on, so this is always false.
  bool remove_player(const std::string& player_id) override;

  /// @copydoc Game::start_round
  /// Picks a prompt the session hasn't used, and starts a new game once one is won. The host
  /// starts a round only with the 3 players it needs.
  StartRoundResult start_round(std::chrono::milliseconds duration) override;

  /// @copydoc Game::submit_word
  /// While sending words, the player's word, replacing any earlier one; while claiming, the word
  /// they claim.
  WordReply submit_word(const std::string& player_id, const std::string& word,
                        const std::optional<std::string>& category) override;

  /// @copydoc Game::submit_votes
  /// `accept` or `reject`, or an object whose `decision` is one, on the current claim.
  GameReply submit_votes(const std::string& player_id,
                         const nlohmann::ordered_json& votes) override;

  /// @copydoc Game::finish_round
  /// While sending words, the player is done; while claiming, they skip; once the claims are
  /// settled, anyone shows the round's scores.
  std::optional<GameReply> finish_round(const std::string& player_id,
                                        std::int64_t round_id) override;

  /// @copydoc Game::end_game
  /// Back in the lobby with no scores.
  std::optional<GameReply> end_game() override;

  /// @copydoc Game::update_settings
  /// `winningScore`, a whole number from 5 to 100, in the lobby only.
  std::optional<GameReply> update_settings(const nlohmann::ordered_json& settings) override;

  /// @copydoc Game::get_olympics_result
  /// Once someone has won, from every player's score.
  [[nodiscard]] std::optional<OlympicsResult> get_olympics_result() const override;

 private:
  /// The players who gave each word, by the word normalized, in the order the words came.
  using WordGroups = nlohmann::ordered_map<std::string, std::vector<std::string>>;

  /**
   * @brief Picks a prompt the session hasn't used, any once all have been, and remembers it.
   * @return It.
   */
  MindMatchPrompt pick_prompt();

  /**
   * @brief Groups the round's words.
   * @return The groups.
   */
  [[nodiscard]] WordGroups group_submissions() const;

  /**
   * @brief A word as the first of its group sent it.
   * @param group The group's players.
   * @return The word.
   */
  [[nodiscard]] const std::string& word_of(const std::vector<std::string>& group) const;

  /**
   * @brief The other words like a word, which its player may claim.
   * @param word The word.
   * @param groups The round's words.
   * @return Each, as its group's first player sent it.
   */
  [[nodiscard]] std::vector<std::string> find_similar_claim_targets(const std::string& word,
                                                                    const WordGroups& groups) const;

  /**
   * @brief Moves on from sending words: to claiming when any word is like another, else to the
   * results. Called only while sending words.
   */
  void move_to_claiming();

  /// Moves to claiming once everyone has sent a word. Called only while sending words.
  void check_all_submitted();

  /**
   * @brief A claim on another word. Called only while claiming.
   * @param player_id The claimant.
   * @param target_word The word they claim.
   * @return Done, or `already_claimed`, `no_claimable_targets` or `target_not_similar_enough`.
   */
  GameReply submit_claim(const std::string& player_id, const std::string& target_word);

  /**
   * @brief A player skips claiming. Called only while claiming.
   * @param player_id The player.
   * @return Done, or `no_action_required` or `already_acted`.
   */
  GameReply skip_claim(const std::string& player_id);

  /**
   * @brief A player has claimed or skipped: marks them, and settles the claims once everyone
   * offered one has acted.
   * @param player_id The player.
   * @return Done.
   */
  GameReply acted(const std::string& player_id);

  /**
   * @brief Marks a player as having claimed or skipped, or as ejected, then settles the claims
   * once everyone offered one has acted.
   * @param player_id The player.
   */
  void mark_acted(const std::string& player_id);

  /**
   * @brief The players offered a claim who haven't yet claimed or skipped.
   * @return Their IDs.
   */
  [[nodiscard]] std::vector<std::string> players_to_act() const;

  /**
   * @brief Turns the claims sent into the claims voted on, one per pair of words, each backed
   * by its claimants; a player who skipped rejects every claim on their word.
   */
  void process_pending_claims();

  /**
   * @brief Each pair of words claimed, once, with its claimants' votes.
   * @return The claims, in the order first claimed.
   */
  [[nodiscard]] std::vector<MindMatchClaim> build_claims() const;

  /**
   * @brief Settles the current claim once every player has voted, and each after it that is
   * settled already, then shows the results once all are.
   */
  void process_vote_result();

  /// Works out the round's results: shown to be confirmed after claims, else scored at once.
  void finalize_results();

  /**
   * @brief The round's results from its words.
   * @param groups The round's words.
   * @return The results.
   */
  [[nodiscard]] MindMatchRoundResult build_results(const WordGroups& groups) const;

  /**
   * @brief Adds the round's points to the current players' scores, then finds any winner.
   * @param score_changes Each player's points.
   */
  void apply_score_changes(const MindMatchScores& score_changes);

  /**
   * @brief The round as everyone sees it.
   * @return It.
   */
  [[nodiscard]] MindMatchRoundState build_round_state() const;

  GameContext context_;
  MindMatchRound round_;
  MindMatchScores scores_;
  std::vector<std::string> winner_ids_;
  int winning_score_;
  /// The prompts used, by ID, as the session remembers them.
  std::set<int> used_prompt_ids_;
};

}  // namespace lancade
