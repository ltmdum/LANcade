// The Undercover games' vote: who each player thinks is the agent, counted by plurality, with a
// new vote after a tie.
#pragma once

#include <functional>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <vector>

#include "shared/api.hpp"
#include "undercovershared/match.hpp"

namespace lancade {

/// A player's name from their ID.
using PlayerNameOf = std::function<std::string(const std::string&)>;

/// What a finished vote round decided.
struct VoteResult {
  bool is_tie = false;
  /// Who was voted out; nullopt after a tie.
  std::optional<std::string> target_player_id = std::nullopt;
};

/**
 * @brief The player a ballot votes for.
 * @param payload The ballot: an object whose `targetPlayerId` is the player's ID.
 * @return The ID, or nullopt when it isn't text or is empty.
 */
[[nodiscard]] std::optional<std::string> extract_target_player_id(
    const nlohmann::ordered_json& payload);

/**
 * @brief Counts the votes each participant received.
 * @param participants The players in the round, who each get a count, in this order.
 * @param current_votes The votes.
 * @param player_name_of Each player's name.
 * @return The counts, most votes first; tied counts in the participants' order.
 */
[[nodiscard]] std::vector<UndercoverVoteTally> tally_votes(
    const std::vector<std::string>& participants, const std::vector<UndercoverVote>& current_votes,
    const PlayerNameOf& player_name_of);

/**
 * @brief Records a player's vote, once each vote round, for another player in the round.
 * @param match The match, in the vote.
 * @param player_id Who voted.
 * @param payload The ballot.
 * @return Done, or `not_participant`, `already_voted`, `invalid_vote`, `invalid_target` or
 * `cannot_vote_self`.
 */
GameReply validate_and_record_vote(UndercoverMatch& match, const std::string& player_id,
                                   const nlohmann::ordered_json& payload);

/**
 * @brief Finishes a vote round once everyone has voted, keeping it with the match: the player
 * with the most votes is voted out, unless others have as many.
 * @param match The match.
 * @param player_name_of Each player's name.
 * @return Whether it was a tie, and who was voted out.
 */
VoteResult finalize_vote_round(UndercoverMatch& match, const PlayerNameOf& player_name_of);

/**
 * @brief Starts a new vote round after a tie, with nobody's vote cast.
 * @param match The match.
 */
void start_new_vote_round(UndercoverMatch& match);

}  // namespace lancade
