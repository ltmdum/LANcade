#include "undercovershared/voting.hpp"

#include <algorithm>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "shared/api.hpp"
#include "shared/utils/contains.hpp"
#include "shared/utils/json-object.hpp"
#include "undercovershared/match.hpp"

namespace lancade {

std::optional<std::string> extract_target_player_id(const nlohmann::ordered_json& payload) {
  std::optional<std::string> target = json_text(payload, "targetPlayerId");
  return target && !target->empty() ? target : std::nullopt;
}

std::vector<UndercoverVoteTally> tally_votes(const std::vector<std::string>& participants,
                                             const std::vector<UndercoverVote>& current_votes,
                                             const PlayerNameOf& player_name_of) {
  std::vector<UndercoverVoteTally> tally;
  tally.reserve(participants.size());
  for (const std::string& player_id : participants) {
    tally.push_back({.player_id = player_id, .player_name = player_name_of(player_id)});
  }
  // Every target is a participant: a vote for anyone else is refused.
  for (const UndercoverVote& vote : current_votes) {
    std::ranges::find(tally, vote.target_player_id, &UndercoverVoteTally::player_id)->count += 1;
  }
  std::ranges::stable_sort(tally, std::ranges::greater{}, &UndercoverVoteTally::count);
  return tally;
}

GameReply validate_and_record_vote(UndercoverMatch& match, const std::string& player_id,
                                   const nlohmann::ordered_json& payload) {
  if (!contains(match.participants, player_id)) {
    return {.ok = false, .reason = "not_participant"};
  }
  if (std::ranges::find(match.current_votes, player_id, &UndercoverVote::player_id) !=
      match.current_votes.end()) {
    return {.ok = false, .reason = "already_voted"};
  }
  const std::optional<std::string> target = extract_target_player_id(payload);
  if (!target) {
    return {.ok = false, .reason = "invalid_vote"};
  }
  if (!contains(match.participants, *target)) {
    return {.ok = false, .reason = "invalid_target"};
  }
  if (*target == player_id) {
    return {.ok = false, .reason = "cannot_vote_self"};
  }
  match.current_votes.push_back({.player_id = player_id, .target_player_id = *target});
  return {};
}

VoteResult finalize_vote_round(UndercoverMatch& match, const PlayerNameOf& player_name_of) {
  std::vector<UndercoverVoteTally> tally =
      tally_votes(match.participants, match.current_votes, player_name_of);
  // A round has at least 3 participants, so the tally has a first and a second.
  const bool is_tie = tally.at(1).count == tally.at(0).count;
  const VoteResult result{
      .is_tie = is_tie,
      .target_player_id = is_tie ? std::nullopt : std::optional(tally.at(0).player_id)};
  match.vote_rounds.push_back({.tally = std::move(tally),
                               .voted_player_ids = voted_player_ids(match),
                               .votes = match.current_votes,
                               .is_tie = result.is_tie,
                               .target_player_id = result.target_player_id});
  return result;
}

void start_new_vote_round(UndercoverMatch& match) {
  match.current_vote_round += 1;
  match.current_votes.clear();
}

}  // namespace lancade
