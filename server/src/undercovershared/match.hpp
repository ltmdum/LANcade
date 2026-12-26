// What every Undercover game's match holds: the phases, the votes and the scores that Undercover
// Agent and Double Bluff share. Node's slices of a match (`RevealSlice`, `VoteSlice`, ...) are
// this one struct, which each game's match is built around.
#pragma once

#include <cstdint>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace lancade {

/// `UndercoverAgentMatchState['state']`: where the match is.
enum class UndercoverPhase : std::uint8_t { idle, reveal, submitting, voting, guessing, finished };

/// Each player's points, by ID, in the order they were first given any: a JavaScript
/// `Record<string, number>`.
using UndercoverScores = nlohmann::ordered_map<std::string, int>;

/// `UndercoverVote`: one player's vote, in a vote round.
struct UndercoverVote {
  std::string player_id;
  std::string target_player_id;
};

/// `UndercoverVoteTally`: one player's votes received, in a vote round.
struct UndercoverVoteTally {
  std::string player_id;
  std::string player_name;
  int count = 0;
};

/// `UndercoverVoteRound`: a vote round once everyone has voted.
struct UndercoverVoteRound {
  /// Each participant's votes received, most first.
  std::vector<UndercoverVoteTally> tally;
  std::vector<std::string> voted_player_ids;
  std::vector<UndercoverVote> votes;
  bool is_tie = false;
  /// Who was voted out; nullopt after a tie.
  std::optional<std::string> target_player_id = std::nullopt;
};

/// The part of Node's `Match` that both games keep, as the shared code changes it. A fresh
/// match is the lobby's.
struct UndercoverMatch {
  std::int64_t id = 0;
  UndercoverPhase state = UndercoverPhase::idle;
  /// The secret word, from the round's start.
  std::optional<std::string> word = std::nullopt;
  /// The agent, from the round's start.
  std::optional<std::string> undercover_player_id = std::nullopt;
  /// Who has seen their role, in the order they looked (a JavaScript `Set`).
  std::vector<std::string> revealed_player_ids;
  /// Who is ready for the clues, in the order they said so.
  std::vector<std::string> ready_player_ids;
  /// The vote rounds finished this round.
  std::vector<UndercoverVoteRound> vote_rounds;
  int current_vote_round = 0;
  /// This vote round's votes, in the order cast: Node's `currentVotes`, whose voters are its
  /// `votedPlayerIds`, since each player votes once a vote round.
  std::vector<UndercoverVote> current_votes;
  bool winner_is_undercover = false;
  /// Why the round ended; nullopt until it has.
  std::optional<std::string> finish_reason = std::nullopt;
  /// The agent's guess at the word, once caught.
  std::optional<std::string> final_guess = std::nullopt;
  /// The players in the round, in the order they joined.
  std::vector<std::string> participants;
};

/// `UndercoverAgentMatchState` and `DoubleBluffMatchState`: the match, as everyone sees it.
struct UndercoverMatchState {
  std::int64_t id = 0;
  UndercoverPhase state = UndercoverPhase::idle;
  /// Double Bluff's clue wave; left out for Undercover Agent.
  std::optional<int> clue_phase = std::nullopt;
  std::optional<std::string> word = std::nullopt;
  std::optional<std::string> undercover_player_id = std::nullopt;
  std::vector<std::string> revealed_player_ids;
  std::vector<std::string> ready_player_ids;
  /// The game's own keys on its clues, as a JSON object, written after `readyPlayerIds`.
  nlohmann::ordered_json clues = nlohmann::ordered_json::object();
  std::vector<UndercoverVoteRound> vote_rounds;
  int current_vote_round = 0;
  std::vector<std::string> voted_player_ids;
  bool winner_is_undercover = false;
  std::optional<std::string> finish_reason = std::nullopt;
  std::optional<std::string> final_guess = std::nullopt;
  std::vector<std::string> participants;
  UndercoverScores scores;
  UndercoverScores round_points;
  std::vector<std::string> winner_ids;
  std::vector<std::string> winner_names;
  int winning_score = 0;
};

/**
 * @brief Writes a vote as JSON.
 * @param json Where.
 * @param vote The vote.
 */
void to_json(nlohmann::ordered_json& json, const UndercoverVote& vote);

/// @copydoc to_json(nlohmann::ordered_json&, const UndercoverVote&)
void to_json(nlohmann::ordered_json& json, const UndercoverVoteTally& tally);

/// @copydoc to_json(nlohmann::ordered_json&, const UndercoverVote&)
void to_json(nlohmann::ordered_json& json, const UndercoverVoteRound& round);

/// @copydoc to_json(nlohmann::ordered_json&, const UndercoverVote&)
void to_json(nlohmann::ordered_json& json, const UndercoverMatchState& match);

/**
 * @brief Whether a list of player IDs holds one, as JavaScript's `includes` or `Set.has`.
 * @param ids The IDs.
 * @param id The ID.
 * @return True when it does.
 */
[[nodiscard]] bool has_id(const std::vector<std::string>& ids, std::string_view id);

/**
 * @brief Who has voted this vote round: Node's `votedPlayerIds`.
 * @param match The match.
 * @return Their IDs, in the order they voted.
 */
[[nodiscard]] std::vector<std::string> voted_player_ids(const UndercoverMatch& match);

}  // namespace lancade
