#include "undercovershared/match.hpp"

#include <algorithm>
#include <nlohmann/json.hpp>
#include <string>
#include <string_view>
#include <vector>

#include "shared/utils/json-object.hpp"

namespace lancade {

NLOHMANN_JSON_SERIALIZE_ENUM(UndercoverPhase, {{UndercoverPhase::idle, "idle"},
                                               {UndercoverPhase::reveal, "reveal"},
                                               {UndercoverPhase::submitting, "submitting"},
                                               {UndercoverPhase::voting, "voting"},
                                               {UndercoverPhase::guessing, "guessing"},
                                               {UndercoverPhase::finished, "finished"}})

void to_json(nlohmann::ordered_json& json, const UndercoverVote& vote) {
  json = json_object({{"playerId", vote.player_id}, {"targetPlayerId", vote.target_player_id}});
}

void to_json(nlohmann::ordered_json& json, const UndercoverVoteTally& tally) {
  json = json_object(
      {{"playerId", tally.player_id}, {"playerName", tally.player_name}, {"count", tally.count}});
}

void to_json(nlohmann::ordered_json& json, const UndercoverVoteRound& round) {
  json = json_object({{"tally", round.tally},
                      {"votedPlayerIds", round.voted_player_ids},
                      {"votes", round.votes},
                      {"isTie", round.is_tie},
                      {"targetPlayerId", nullable(round.target_player_id)}});
}

void to_json(nlohmann::ordered_json& json, const UndercoverMatchState& match) {
  json = json_object({{"id", match.id},
                      {"state", match.state},
                      {"cluePhase", match.clue_phase},
                      {"word", nullable(match.word)},
                      {"undercoverPlayerId", nullable(match.undercover_player_id)},
                      {"revealedPlayerIds", match.revealed_player_ids},
                      {"readyPlayerIds", match.ready_player_ids}});
  json.update(match.clues);
  json.update(json_object({{"voteRounds", match.vote_rounds},
                           {"currentVoteRound", match.current_vote_round},
                           {"votedPlayerIds", match.voted_player_ids},
                           {"winnerIsUndercover", match.winner_is_undercover},
                           {"finishReason", nullable(match.finish_reason)},
                           {"finalGuess", nullable(match.final_guess)},
                           {"participants", match.participants},
                           {"scores", match.scores},
                           {"roundPoints", match.round_points},
                           {"winnerIds", match.winner_ids},
                           {"winnerNames", match.winner_names},
                           {"winningScore", match.winning_score}}));
}

bool has_id(const std::vector<std::string>& ids, std::string_view id) {
  return std::ranges::find(ids, id) != ids.end();
}

std::vector<std::string> voted_player_ids(const UndercoverMatch& match) {
  std::vector<std::string> voters;
  voters.reserve(match.current_votes.size());
  for (const UndercoverVote& vote : match.current_votes) {
    voters.push_back(vote.player_id);
  }
  return voters;
}

}  // namespace lancade
