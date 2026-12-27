#include "undercoverAgent/undercoveragent.hpp"

#include <algorithm>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/utils/json-object.hpp"
#include "shared/utils/normalize-word.hpp"
#include "shared/utils/random.hpp"
#include "undercovershared/match.hpp"
#include "undercovershared/undercover-engine.hpp"

namespace lancade {

void to_json(nlohmann::ordered_json& json, const UndercoverSubmission& submission) {
  json = json_object({{"playerId", submission.player_id},
                      {"playerName", submission.player_name},
                      {"words", submission.words}});
}

void to_json(nlohmann::ordered_json& json, const UndercoverAgentClues& clues) {
  json = json_object({{"turnOrder", clues.turn_order},
                      {"currentTurnIndex", clues.current_turn_index},
                      {"currentTurnPlayerId", nullable(clues.current_turn_player_id)},
                      {"submissions", clues.submissions},
                      {"usedWords", clues.used_words},
                      {"roundSubmittedPlayerIds", clues.round_submitted_player_ids}});
}

UndercoverAgentGame::UndercoverAgentGame(GameContext context)
    : UndercoverEngine(std::move(context), "undercoveragent:used-words") {}

void UndercoverAgentGame::begin_clues() {
  turn_order_ = match().participants;
  shuffle(turn_order_, context().random());
  current_turn_index_ = 0;
  current_turn_player_id_ = turn_order_.front();
  round_submitted_player_ids_.clear();
}

WordReply UndercoverAgentGame::submit_clue(const std::string& player_id, const std::string& word) {
  if (player_id != current_turn_player_id_) {
    return {.ok = false, .reason = "not_your_turn"};
  }
  const bool secret = is_secret_word(word);
  if (!secret && is_word_already_submitted(normalize_word(word))) {
    return {.ok = false, .reason = "duplicate"};
  }
  submissions_[player_id].push_back(word);
  // Each player gives one clue a round, so they aren't in the list yet.
  round_submitted_player_ids_.push_back(player_id);
  if (secret) {
    finish_on_secret_word(player_id);
  } else {
    advance_turn();
  }
  return {};
}

bool UndercoverAgentGame::is_word_already_submitted(const std::string& word) const {
  return std::ranges::any_of(submissions_, [&word](const auto& entry) {
    return std::ranges::any_of(
        entry.second, [&word](const std::string& given) { return normalize_word(given) == word; });
  });
}

void UndercoverAgentGame::advance_turn() {
  if (round_submitted_player_ids_.size() >= match().participants.size()) {
    move_to_voting();
    return;
  }
  current_turn_index_ += 1;
  current_turn_player_id_ = turn_order_.at(current_turn_index_);
  context().on_state_change();
}

std::vector<std::string> UndercoverAgentGame::waiting_on_clues() const {
  // Someone's turn from the clues' start until the vote.
  return {current_turn_player_id_.value_or("")};
}

void UndercoverAgentGame::clear_clues() {
  turn_order_.clear();
  current_turn_index_ = 0;
  current_turn_player_id_.reset();
  submissions_.clear();
  round_submitted_player_ids_.clear();
}

void UndercoverAgentGame::show_clues(UndercoverMatchState& shown) const {
  UndercoverAgentClues clues{.turn_order = turn_order_,
                             .current_turn_index = current_turn_index_,
                             .current_turn_player_id = current_turn_player_id_,
                             .submissions = {},
                             .used_words = {},
                             .round_submitted_player_ids = round_submitted_player_ids_};
  for (const auto& [player_id, words] : submissions_) {
    clues.submissions.push_back({.player_id = player_id,
                                 .player_name = context().player_store().get_player_name(player_id),
                                 .words = words});
  }
  shown.clues = clues;
}

}  // namespace lancade
