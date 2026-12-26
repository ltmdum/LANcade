#include "mindMatch/mindmatch.hpp"

#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <iterator>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "mindMatch/prompts.hpp"
#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/olympics.hpp"
#include "shared/stores/game-base.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"
#include "shared/utils/json-object.hpp"
#include "shared/utils/normalize-word.hpp"
#include "shared/utils/word-similarity.hpp"

namespace lancade {
namespace {

/// The score that wins, unless the Game Master sets another.
constexpr int kDefaultWinningScore = 25;

/// The lowest and highest winning score the Game Master may set.
constexpr int kLowestWinningScore = 5;
constexpr int kHighestWinningScore = 100;

/// Each player's points for a word exactly one other player gave.
constexpr int kPointsForPair = 3;

/// Each player's points for a word three or more players gave.
constexpr int kPointsForGroup = 1;

/// How alike, from 0 to 1, a word must be to another for its player to claim it.
constexpr double kSimilarityThreshold = 0.6;

/// Where the session remembers the prompts used.
constexpr std::string_view kUsedPromptsKey = "mindmatch:used-prompts";

/// The lifecycle stage of each round step, in `MindMatchRoundStep`'s order. Once someone has
/// won, the game is complete.
constexpr std::array<LifecycleStage, 6> kStageByStep{
    LifecycleStage::lobby,   LifecycleStage::playing, LifecycleStage::playing,
    LifecycleStage::playing, LifecycleStage::playing, LifecycleStage::between_rounds};

/**
 * @brief A refusal.
 * @param reason Why.
 * @return It.
 */
GameReply refused(std::string reason) { return {.ok = false, .reason = std::move(reason)}; }

/**
 * @brief Whether a list holds a value.
 * @param list The list.
 * @param value The value.
 * @return True when it does.
 */
bool contains(const std::vector<std::string>& list, const std::string& value) {
  return std::ranges::find(list, value) != list.end();
}

/**
 * @brief Whether a setting is a winning score the Game Master may set.
 * @param value The setting.
 * @return True for a whole number from 5 to 100.
 */
bool is_winning_score(const nlohmann::ordered_json& value) {
  if (!value.is_number()) {
    return false;
  }
  const auto score = value.get<double>();
  return std::trunc(score) == score && score >= kLowestWinningScore &&
         score <= kHighestWinningScore;
}

/**
 * @brief A player's points for their word.
 * @param players How many players gave it.
 * @return 3 for a pair, 1 for three or more, else nothing.
 */
int group_points(std::size_t players) {
  if (players == 2) {
    return kPointsForPair;
  }
  return players > 2 ? kPointsForGroup : 0;
}

}  // namespace

NLOHMANN_JSON_SERIALIZE_ENUM(MindMatchBlank,
                             {{MindMatchBlank::before, "before"}, {MindMatchBlank::after, "after"}})

NLOHMANN_JSON_SERIALIZE_ENUM(MindMatchRoundStep,
                             {{MindMatchRoundStep::idle, "idle"},
                              {MindMatchRoundStep::submitting, "submitting"},
                              {MindMatchRoundStep::claiming, "claiming"},
                              {MindMatchRoundStep::voting, "voting"},
                              {MindMatchRoundStep::voting_results, "voting_results"},
                              {MindMatchRoundStep::results, "results"}})

NLOHMANN_JSON_SERIALIZE_ENUM(MindMatchVote,
                             {{MindMatchVote::accept, "accept"}, {MindMatchVote::reject, "reject"}})

void to_json(nlohmann::ordered_json& json, const MindMatchPrompt& prompt) {
  json = json_object({{"id", prompt.id},
                      {"text", std::string(prompt.text)},
                      {"blankPosition", prompt.blank_position}});
}

void to_json(nlohmann::ordered_json& json, const MindMatchSubmission& submission) {
  json = json_object({{"playerId", submission.player_id},
                      {"playerName", submission.player_name},
                      {"word", submission.word}});
}

void to_json(nlohmann::ordered_json& json, const MindMatchClaim& claim) {
  json = json_object({{"claimantId", claim.claimant_id},
                      {"claimantName", claim.claimant_name},
                      {"claimantWord", claim.claimant_word},
                      {"targetWord", claim.target_word},
                      {"targetPlayerIds", claim.target_player_ids},
                      {"votes", claim.votes},
                      {"resolved", claim.resolved},
                      {"accepted", claim.accepted},
                      {"isMutual", claim.is_mutual},
                      {"involvedPlayers", claim.involved_players}});
}

void to_json(nlohmann::ordered_json& json, const MindMatchWordGroup& group) {
  json = json_object({{"word", group.word},
                      {"playerIds", group.player_ids},
                      {"playerNames", group.player_names},
                      {"points", group.points}});
}

void to_json(nlohmann::ordered_json& json, const MindMatchRoundResult& result) {
  json = json_object({{"groups", result.groups}, {"scoreChanges", result.score_changes}});
}

void to_json(nlohmann::ordered_json& json, const MindMatchRoundState& round) {
  json = json_object({{"id", round.id},
                      {"state", round.state},
                      {"prompt", nullable(round.prompt)},
                      {"submissions", round.submissions},
                      {"submittedPlayerIds", round.submitted_player_ids},
                      {"durationMs", nullptr},
                      {"startedAt", nullable(round.started_at)},
                      {"endsAt", nullptr},
                      {"claims", round.claims},
                      {"currentClaimIndex", round.current_claim_index},
                      {"result", nullable(round.result)},
                      {"claimableTargets", round.claimable_targets}});
}

MindMatchGame::MindMatchGame(GameContext context)
    : context_(std::move(context)), winning_score_(kDefaultWinningScore) {
  const auto stored = context_.session().remembered.find(kUsedPromptsKey);
  if (stored != context_.session().remembered.end()) {
    for (const std::string& id : stored->second) {
      used_prompt_ids_.insert(std::stoi(id));
    }
  }
}

nlohmann::ordered_json MindMatchGame::get_state() const {
  const PlayerStore& players = context_.player_store();
  std::vector<std::string> winner_names;
  std::ranges::transform(winner_ids_, std::back_inserter(winner_names),
                         [&players](const std::string& id) { return players.get_player_name(id); });
  nlohmann::ordered_json state =
      build_base_state(context_, {.categories = {}, .selected_category = ""});
  state["gameSettings"] = json_object({{"winningScore", winning_score_}});
  state["round"] = build_round_state();
  state["scores"] = scores_;
  state["winnerIds"] = winner_ids_;
  state["winnerNames"] = winner_names;
  return state;
}

LifecycleStage MindMatchGame::get_lifecycle_stage() const {
  if (!winner_ids_.empty()) {
    return LifecycleStage::complete;
  }
  return kStageByStep.at(static_cast<std::size_t>(round_.state));
}

JoinPlayerResult MindMatchGame::join_player(const JoinPlayerPayload& payload) {
  JoinPlayerResult result = context_.player_store().join_player(payload);
  if (result.ok) {
    // A rename keeps the score.
    scores_.emplace(result.player_id, 0);
    context_.on_state_change();
  }
  return result;
}

std::vector<std::string> MindMatchGame::get_waiting_on() const {
  // The players who haven't done what `done` checks.
  const auto players_without = [this](const auto& done) {
    std::vector<std::string> waiting = context_.player_store().get_player_ids();
    std::erase_if(waiting, done);
    return waiting;
  };
  if (round_.state == MindMatchRoundStep::submitting) {
    return players_without(
        [this](const std::string& id) { return round_.submissions.count(id) != 0; });
  }
  if (round_.state == MindMatchRoundStep::claiming) {
    return players_to_act();
  }
  if (round_.state == MindMatchRoundStep::voting) {
    // While voting, there is always a claim to vote on.
    const auto& votes = round_.claims.at(round_.current_claim_index).votes;
    return players_without([&votes](const std::string& id) { return votes.count(id) != 0; });
  }
  return {};
}

bool MindMatchGame::remove_player(const std::string& player_id) {
  scores_.erase(player_id);
  round_.finished_by_player.erase(player_id);
  if (round_.state == MindMatchRoundStep::submitting) {
    check_all_submitted();
  } else if (round_.state == MindMatchRoundStep::claiming) {
    mark_acted(player_id);
  } else if (round_.state == MindMatchRoundStep::voting) {
    process_vote_result();
  }
  return false;
}

StartRoundResult MindMatchGame::start_round(std::chrono::milliseconds /*duration*/) {
  if (!winner_ids_.empty()) {
    winner_ids_.clear();
    scores_.clear();
    used_prompt_ids_.clear();
  }
  for (const std::string& id : context_.player_store().get_player_ids()) {
    scores_.emplace(id, 0);
  }
  const MindMatchPrompt prompt = pick_prompt();
  round_ = MindMatchRound{.id = round_.id + 1,
                          .state = MindMatchRoundStep::submitting,
                          .prompt = prompt,
                          .submissions = {},
                          .started_at = context_.clock().now(),
                          .pending_claims = {},
                          .claimed_or_skipped_players = {},
                          .claimable_targets = {},
                          .claims = {},
                          .current_claim_index = 0,
                          .result = std::nullopt,
                          .finished_by_player = {}};
  context_.on_state_change();
  return {.ok = true, .round_id = round_.id, .letter = std::nullopt};
}

WordReply MindMatchGame::submit_word(const std::string& player_id, const std::string& word,
                                     const std::optional<std::string>& /*category*/) {
  if (round_.state == MindMatchRoundStep::claiming) {
    const GameReply claimed = submit_claim(player_id, word);
    return {.ok = claimed.ok, .reason = claimed.reason};
  }
  if (round_.state != MindMatchRoundStep::submitting) {
    return {.ok = false, .reason = "round_not_active"};
  }
  // The route has trimmed the word and refused an empty one.
  round_.submissions[player_id] = word;
  check_all_submitted();
  // Moving to claiming has said the state changed.
  if (round_.state == MindMatchRoundStep::submitting) {
    context_.on_state_change();
  }
  return {};
}

GameReply MindMatchGame::submit_votes(const std::string& player_id,
                                      const nlohmann::ordered_json& votes) {
  if (round_.state != MindMatchRoundStep::voting) {
    return refused("not_voting");
  }
  // While voting, there is always a claim to vote on.
  MindMatchClaim& claim = round_.claims.at(round_.current_claim_index);
  if (claim.votes.count(player_id) != 0) {
    return refused("already_voted");
  }
  const nlohmann::ordered_json* decision = json_field(votes, "decision");
  if (decision == nullptr) {
    decision = &votes;
  }
  if (*decision != "accept" && *decision != "reject") {
    return refused("invalid_vote");
  }
  claim.votes[player_id] = *decision == "accept" ? MindMatchVote::accept : MindMatchVote::reject;
  process_vote_result();
  return {};
}

std::optional<GameReply> MindMatchGame::finish_round(const std::string& player_id,
                                                     std::int64_t round_id) {
  // Settling the claims worked out the results, to be confirmed.
  if (round_.result && round_.state == MindMatchRoundStep::voting_results) {
    round_.state = MindMatchRoundStep::results;
    apply_score_changes(round_.result->score_changes);
    context_.on_state_change();
    return GameReply{};
  }
  if (round_.state == MindMatchRoundStep::submitting) {
    if (round_id != round_.id) {
      return refused("wrong_round");
    }
    round_.finished_by_player.insert(player_id);
    if (round_.finished_by_player.size() >= context_.player_store().get_player_ids().size()) {
      move_to_claiming();
    } else {
      context_.on_state_change();
    }
    return GameReply{};
  }
  if (round_.state == MindMatchRoundStep::claiming) {
    return skip_claim(player_id);
  }
  return refused("invalid_state");
}

std::optional<GameReply> MindMatchGame::end_game() {
  // A game is won only at a round's results, so the lobby never has a winner.
  if (round_.state == MindMatchRoundStep::idle) {
    return refused("not_active");
  }
  round_ = MindMatchRound{};
  scores_.clear();
  winner_ids_.clear();
  context_.on_state_change();
  return GameReply{};
}

std::optional<GameReply> MindMatchGame::update_settings(const nlohmann::ordered_json& settings) {
  // The lobby never has a winner.
  if (round_.state != MindMatchRoundStep::idle) {
    return refused("game_active");
  }
  bool changed = false;
  // An array's keys are its indexes, as JavaScript's `Object.keys` gives them.
  for (const auto& setting : settings.items()) {
    if (setting.key() != "winningScore") {
      return refused("unknown_setting");
    }
    if (!is_winning_score(setting.value())) {
      return refused("invalid_value");
    }
    winning_score_ = setting.value().get<int>();
    changed = true;
  }
  if (changed) {
    context_.on_state_change();
  }
  return GameReply{};
}

std::optional<OlympicsResult> MindMatchGame::get_olympics_result() const {
  if (winner_ids_.empty()) {
    return std::nullopt;
  }
  // Only current players have scores.
  PodiumScores scored;
  for (const auto& [id, score] : scores_) {
    scored.emplace_back(context_.player_store().get_player_name(id), score);
  }
  const std::size_t player_count = scored.size();
  return OlympicsResult{.podium = build_podium_from_scores(std::move(scored)),
                        .player_count = player_count};
}

MindMatchPrompt MindMatchGame::pick_prompt() {
  std::vector<MindMatchPrompt> available;
  std::ranges::copy_if(
      kMindMatchPrompts, std::back_inserter(available),
      [this](const MindMatchPrompt& prompt) { return !used_prompt_ids_.contains(prompt.id); });
  if (available.empty()) {
    available.assign(kMindMatchPrompts.begin(), kMindMatchPrompts.end());
  }
  const auto index =
      static_cast<std::size_t>(context_.random().next() * static_cast<double>(available.size()));
  const MindMatchPrompt prompt = available.at(index);
  if (used_prompt_ids_.size() >= kMindMatchPrompts.size()) {
    used_prompt_ids_.clear();
  }
  used_prompt_ids_.insert(prompt.id);
  std::vector<std::string>& remembered =
      context_.session().remembered[std::string(kUsedPromptsKey)];
  remembered.clear();
  std::ranges::transform(used_prompt_ids_, std::back_inserter(remembered),
                         [](int id) { return std::to_string(id); });
  return prompt;
}

MindMatchGame::WordGroups MindMatchGame::group_submissions() const {
  WordGroups groups;
  for (const auto& [id, word] : round_.submissions) {
    groups[normalize_word(word)].push_back(id);
  }
  return groups;
}

const std::string& MindMatchGame::word_of(const std::vector<std::string>& group) const {
  return round_.submissions.at(group.front());
}

std::vector<std::string> MindMatchGame::find_similar_claim_targets(const std::string& word,
                                                                   const WordGroups& groups) const {
  std::vector<std::string> similar;
  const std::string normalized = normalize_word(word);
  for (const auto& [other, group] : groups) {
    if (other != normalized && calculate_similarity(normalized, other) >= kSimilarityThreshold) {
      similar.push_back(word_of(group));
    }
  }
  return similar;
}

void MindMatchGame::move_to_claiming() {
  const WordGroups groups = group_submissions();
  round_.claimable_targets.clear();
  for (const auto& [id, word] : round_.submissions) {
    std::vector<std::string> similar = find_similar_claim_targets(word, groups);
    if (!similar.empty()) {
      round_.claimable_targets[id] = std::move(similar);
    }
  }
  if (round_.claimable_targets.empty()) {
    finalize_results();
    return;
  }
  round_.state = MindMatchRoundStep::claiming;
  round_.pending_claims.clear();
  round_.claimed_or_skipped_players.clear();
  round_.claims.clear();
  round_.current_claim_index = 0;
  context_.on_state_change();
}

void MindMatchGame::check_all_submitted() {
  if (round_.submissions.size() >= context_.player_store().get_player_ids().size()) {
    move_to_claiming();
  }
}

GameReply MindMatchGame::submit_claim(const std::string& player_id,
                                      const std::string& target_word) {
  if (contains(round_.claimed_or_skipped_players, player_id)) {
    return refused("already_claimed");
  }
  const auto allowed = round_.claimable_targets.find(player_id);
  if (allowed == round_.claimable_targets.end()) {
    return refused("no_claimable_targets");
  }
  // Each target is another word of the round, so its group is there to claim.
  const std::string normalized = normalize_word(target_word);
  if (std::ranges::none_of(allowed->second, [&normalized](const std::string& target) {
        return normalize_word(target) == normalized;
      })) {
    return refused("target_not_similar_enough");
  }
  round_.pending_claims.push_back({.claimant_id = player_id, .target_word = target_word});
  return acted(player_id);
}

GameReply MindMatchGame::skip_claim(const std::string& player_id) {
  if (round_.claimable_targets.count(player_id) == 0) {
    return refused("no_action_required");
  }
  if (contains(round_.claimed_or_skipped_players, player_id)) {
    return refused("already_acted");
  }
  return acted(player_id);
}

GameReply MindMatchGame::acted(const std::string& player_id) {
  mark_acted(player_id);
  // Settling the claims has said the state changed.
  if (round_.state == MindMatchRoundStep::claiming) {
    context_.on_state_change();
  }
  return {};
}

void MindMatchGame::mark_acted(const std::string& player_id) {
  round_.claimed_or_skipped_players.push_back(player_id);
  if (players_to_act().empty()) {
    process_pending_claims();
  }
}

std::vector<std::string> MindMatchGame::players_to_act() const {
  std::vector<std::string> waiting;
  for (const auto& [id, targets] : round_.claimable_targets) {
    if (!contains(round_.claimed_or_skipped_players, id)) {
      waiting.push_back(id);
    }
  }
  return waiting;
}

void MindMatchGame::process_pending_claims() {
  round_.claims = build_claims();
  round_.current_claim_index = 0;
  // A player who skipped rejects every claim on their word.
  for (const std::string& id : round_.claimed_or_skipped_players) {
    if (std::ranges::any_of(round_.pending_claims,
                            [&id](const auto& pending) { return pending.claimant_id == id; })) {
      continue;
    }
    for (MindMatchClaim& claim : round_.claims) {
      if (contains(claim.target_player_ids, id)) {
        claim.votes[id] = MindMatchVote::reject;
      }
    }
  }
  if (round_.claims.empty()) {
    finalize_results();
    return;
  }
  round_.state = MindMatchRoundStep::voting;
  process_vote_result();
}

std::vector<MindMatchClaim> MindMatchGame::build_claims() const {
  // Each claimant sent a word, and claimed another word of the round.
  const WordGroups groups = group_submissions();
  nlohmann::ordered_map<std::string, MindMatchClaim> claims;
  for (const auto& [claimant_id, target_word] : round_.pending_claims) {
    const std::string& claimant_word = round_.submissions.at(claimant_id);
    const std::string claimant_key = normalize_word(claimant_word);
    const std::string target_key = normalize_word(target_word);
    const std::vector<std::string>& claimant_group = groups.at(claimant_key);
    const std::vector<std::string>& target_group = groups.at(target_key);
    const auto [first, second] = std::minmax(claimant_key, target_key);
    std::string key = first;
    key.append(1, '\0').append(second);
    if (claims.count(key) == 0) {
      MindMatchWords involved;
      for (const std::string& id : claimant_group) {
        involved[id] = round_.submissions.at(id);
      }
      for (const std::string& id : target_group) {
        involved[id] = round_.submissions.at(id);
      }
      claims[key] = {.claimant_id = claimant_id,
                     .claimant_name = context_.player_store().get_player_name(claimant_id),
                     .claimant_word = claimant_word,
                     .target_word = word_of(target_group),
                     .target_player_ids = target_group,
                     .votes = {},
                     .resolved = false,
                     .accepted = false,
                     .is_mutual = false,
                     .involved_players = std::move(involved)};
    }
    claims[key].votes[claimant_id] = MindMatchVote::accept;
  }
  std::vector<MindMatchClaim> built;
  for (auto& [key, claim] : claims) {
    built.push_back(std::move(claim));
  }
  return built;
}

void MindMatchGame::process_vote_result() {
  for (; round_.current_claim_index < round_.claims.size(); ++round_.current_claim_index) {
    MindMatchClaim& claim = round_.claims.at(round_.current_claim_index);
    // Votes from players since ejected still count.
    const std::size_t voters = context_.player_store().get_player_ids().size();
    if (claim.votes.size() < voters) {
      context_.on_state_change();
      return;
    }
    const auto accepts = static_cast<std::size_t>(std::ranges::count_if(
        claim.votes, [](const auto& vote) { return vote.second == MindMatchVote::accept; }));
    claim.accepted = 2 * accepts > voters;
    claim.resolved = true;
    if (claim.accepted) {
      // The claimant's word, and everyone who gave it, joins the target word's group. An earlier
      // claim may have moved them already.
      const std::string target_word = round_.submissions.at(claim.target_player_ids.front());
      const std::string claimant_key = normalize_word(claim.claimant_word);
      for (auto& [id, word] : round_.submissions) {
        if (normalize_word(word) == claimant_key) {
          word = target_word;
        }
      }
    }
  }
  finalize_results();
}

void MindMatchGame::finalize_results() {
  MindMatchRoundResult result = build_results(group_submissions());
  if (round_.claims.empty()) {
    round_.state = MindMatchRoundStep::results;
    apply_score_changes(result.score_changes);
  } else {
    round_.state = MindMatchRoundStep::voting_results;
  }
  round_.result = std::move(result);
  context_.on_state_change();
}

MindMatchRoundResult MindMatchGame::build_results(const WordGroups& groups) const {
  MindMatchRoundResult result;
  for (const auto& [key, ids] : groups) {
    MindMatchWordGroup group{.word = word_of(ids),
                             .player_ids = ids,
                             .player_names = {},
                             .points = group_points(ids.size())};
    for (const std::string& id : ids) {
      group.player_names.push_back(context_.player_store().get_player_name(id));
      result.score_changes[id] = group.points;
    }
    result.groups.push_back(std::move(group));
  }
  std::ranges::stable_sort(result.groups, [](const auto& a, const auto& b) {
    if (a.points != b.points) {
      return a.points > b.points;
    }
    return a.player_ids.size() > b.player_ids.size();
  });
  return result;
}

void MindMatchGame::apply_score_changes(const MindMatchScores& score_changes) {
  // Ejected players score nothing, even when their word still counted.
  const PlayerStore& players = context_.player_store();
  for (const auto& [id, points] : score_changes) {
    if (players.has_player(id)) {
      scores_[id] += points;
    }
  }
  // Scores are never below 0, and the winning score is at least 5.
  int best = 0;
  for (const auto& [id, score] : scores_) {
    best = std::max(best, score);
  }
  winner_ids_.clear();
  if (best < winning_score_) {
    return;
  }
  for (const auto& [id, score] : scores_) {
    if (score == best) {
      winner_ids_.push_back(id);
    }
  }
}

MindMatchRoundState MindMatchGame::build_round_state() const {
  MindMatchRoundState shown{.id = round_.id,
                            .state = round_.state,
                            .prompt = round_.prompt,
                            .submissions = {},
                            .submitted_player_ids = {},
                            .started_at = round_.started_at,
                            .claimable_targets = round_.claimable_targets,
                            .claims = round_.claims,
                            .current_claim_index = round_.current_claim_index,
                            .result = round_.result};
  // The words are shown once they are all in.
  const bool shown_words =
      round_.state != MindMatchRoundStep::idle && round_.state != MindMatchRoundStep::submitting;
  for (const auto& [id, word] : round_.submissions) {
    shown.submitted_player_ids.push_back(id);
    if (shown_words) {
      shown.submissions.push_back({.player_id = id,
                                   .player_name = context_.player_store().get_player_name(id),
                                   .word = word});
    }
  }
  return shown;
}

}  // namespace lancade
