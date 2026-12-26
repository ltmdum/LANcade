#include "undercovershared/undercover-engine.hpp"

#include <array>
#include <chrono>
#include <cmath>
#include <cstddef>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/olympics.hpp"
#include "shared/stores/game-base.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"
#include "shared/utils/json-object.hpp"
#include "shared/utils/normalize-word.hpp"
#include "undercovershared/match.hpp"
#include "undercovershared/phases.hpp"
#include "undercovershared/random.hpp"
#include "undercovershared/scoring.hpp"
#include "undercovershared/voting.hpp"
#include "undercovershared/words.hpp"

namespace lancade {
namespace {

/// The winning score until the Game Master changes it.
constexpr int kDefaultWinningScore = 5;

/// The lowest and highest winning scores the Game Master may set.
constexpr double kMinWinningScore = 1;
constexpr double kMaxWinningScore = 50;

/// The lifecycle stage of each match state, in `UndercoverPhase`'s order. An idle match that has
/// finished a round is between rounds (see get_lifecycle_stage).
constexpr std::array<LifecycleStage, 6> kStageByPhase{
    LifecycleStage::lobby,   LifecycleStage::playing, LifecycleStage::playing,
    LifecycleStage::playing, LifecycleStage::playing, LifecycleStage::complete};

/**
 * @brief A refusal.
 * @param reason Why.
 * @return It.
 */
GameReply refused(std::string reason) { return {.ok = false, .reason = std::move(reason)}; }

/**
 * @brief Whether a setting's value is a winning score: a whole number from 1 to 50, as
 * JavaScript's `Number.isInteger` sees it.
 * @param value The value.
 * @return True when it is.
 */
bool is_winning_score(const nlohmann::ordered_json& value) {
  if (!value.is_number()) {
    return false;
  }
  const auto number = value.get<double>();
  return std::trunc(number) == number && number >= kMinWinningScore && number <= kMaxWinningScore;
}

}  // namespace

UndercoverEngine::UndercoverEngine(GameContext context, std::string used_words_key)
    : context_(std::move(context)),
      used_words_key_(std::move(used_words_key)),
      winning_score_(kDefaultWinningScore) {}

const GameContext& UndercoverEngine::context() const { return context_; }

const UndercoverMatch& UndercoverEngine::match() const { return match_; }

nlohmann::ordered_json UndercoverEngine::get_state() const {
  nlohmann::ordered_json state =
      build_base_state(context_, {.categories = {}, .selected_category = ""});
  state["gameSettings"] = json_object({{"winningScore", winning_score_}});
  state["match"] = match_state();
  return state;
}

UndercoverMatchState UndercoverEngine::match_state() const {
  std::vector<std::string> winner_names;
  winner_names.reserve(winner_ids_.size());
  for (const std::string& id : winner_ids_) {
    winner_names.push_back(context_.player_store().get_player_name(id));
  }
  UndercoverMatchState shown{
      .id = match_.id,
      .state = winner_ids_.empty() ? match_.state : UndercoverPhase::finished,
      .word = match_.word,
      .undercover_player_id = match_.undercover_player_id,
      .revealed_player_ids = match_.revealed_player_ids,
      .ready_player_ids = match_.ready_player_ids,
      .vote_rounds = match_.vote_rounds,
      .current_vote_round = match_.current_vote_round,
      .voted_player_ids = voted_player_ids(match_),
      .winner_is_undercover = match_.winner_is_undercover,
      .finish_reason = match_.finish_reason,
      .final_guess = match_.final_guess,
      .participants = match_.participants,
      .scores = scores_,
      .round_points = round_points_,
      .winner_ids = winner_ids_,
      .winner_names = std::move(winner_names),
      .winning_score = winning_score_,
  };
  show_clues(shown);
  return shown;
}

LifecycleStage UndercoverEngine::get_lifecycle_stage() const {
  if (!winner_ids_.empty()) {
    return LifecycleStage::complete;
  }
  if (match_.state == UndercoverPhase::idle && match_.finish_reason) {
    return LifecycleStage::between_rounds;
  }
  return kStageByPhase.at(static_cast<std::size_t>(match_.state));
}

JoinPlayerResult UndercoverEngine::join_player(const JoinPlayerPayload& payload) {
  JoinPlayerResult result = context_.player_store().join_player(payload);
  if (result.ok) {
    scores_.emplace(result.player_id, 0);
    context_.on_state_change();
  }
  return result;
}

std::vector<std::string> UndercoverEngine::get_waiting_on() const {
  return get_undercover_waiting_on(match_, [this] { return waiting_on_clues(); });
}

bool UndercoverEngine::remove_player(const std::string& player_id) {
  scores_.erase(player_id);
  round_points_.erase(player_id);
  if (!end_round_for_ejection(match_)) {
    return false;
  }
  round_points_.clear();
  return true;
}

StartRoundResult UndercoverEngine::start_round(std::chrono::milliseconds /*duration*/) {
  match_ = UndercoverMatch{};
  clear_clues();
  // As in Node, which starts from a fresh match each round: the ID is 1 in every round.
  match_.id += 1;
  match_.state = UndercoverPhase::reveal;
  match_.participants = context_.player_store().get_player_ids();
  for (const std::string& player_id : match_.participants) {
    scores_.emplace(player_id, 0);
  }
  round_points_.clear();
  std::vector<std::string>& used_words = context_.session().remembered[used_words_key_];
  match_.word =
      select_random_word(context_.word_lists().common_words(), used_words, context_.random());
  used_words.push_back(*match_.word);
  match_.undercover_player_id = pick_random(match_.participants, context_.random());
  context_.on_state_change();
  return {.ok = true, .round_id = match_.id};
}

WordReply UndercoverEngine::submit_word(const std::string& player_id, const std::string& word,
                                        const std::optional<std::string>& /*category*/) {
  switch (match_.state) {
    case UndercoverPhase::reveal:
      return handle_reveal_phase(player_id, word);
    case UndercoverPhase::submitting:
      return submit_clue(player_id, word);
    case UndercoverPhase::guessing:
      return handle_guessing_phase(player_id, word);
    default:
      return {.ok = false, .reason = "invalid_state"};
  }
}

WordReply UndercoverEngine::handle_reveal_phase(const std::string& player_id,
                                                const std::string& word) {
  if (!has_id(match_.participants, player_id)) {
    return {.ok = false, .reason = "not_participant"};
  }
  const std::string command = uppercase_word(word);
  if (command == "REVEAL") {
    WordReply result = handle_reveal_action(match_, player_id);
    if (result.ok) {
      context_.on_state_change();
    }
    return result;
  }
  if (command == "READY") {
    WordReply result = handle_ready_action(match_, player_id, [this] {
      match_.state = UndercoverPhase::submitting;
      begin_clues();
      context_.on_state_change();
    });
    if (result.ok && match_.state == UndercoverPhase::reveal) {
      context_.on_state_change();
    }
    return result;
  }
  return {.ok = false, .reason = "invalid_command"};
}

bool UndercoverEngine::is_secret_word(const std::string& word) const {
  // The word is picked as the round starts.
  return normalize_word(word) == normalize_word(match_.word.value_or(""));
}

void UndercoverEngine::finish_on_secret_word(const std::string& revealer_id) {
  apply_outcome(compute_secret_word_outcome(match_, scores_, revealer_id));
  context_.on_state_change();
}

void UndercoverEngine::move_to_voting() {
  match_.state = UndercoverPhase::voting;
  match_.current_vote_round = 1;
  match_.current_votes.clear();
  match_.vote_rounds.clear();
  context_.on_state_change();
}

GameReply UndercoverEngine::submit_votes(const std::string& player_id,
                                         const nlohmann::ordered_json& votes) {
  if (match_.state != UndercoverPhase::voting) {
    return refused("not_voting");
  }
  GameReply result = validate_and_record_vote(match_, player_id, votes);
  if (!result.ok) {
    return result;
  }
  if (match_.current_votes.size() >= match_.participants.size()) {
    process_vote_results();
  } else {
    context_.on_state_change();
  }
  return {};
}

void UndercoverEngine::process_vote_results() {
  const VoteResult vote = finalize_vote_round(match_, [this](const std::string& id) {
    return context_.player_store().get_player_name(id);
  });
  if (vote.is_tie) {
    start_new_vote_round(match_);
    context_.on_state_change();
  } else if (vote.target_player_id == match_.undercover_player_id) {
    match_.state = UndercoverPhase::guessing;
    context_.on_state_change();
  } else {
    resolve_round(std::nullopt);
  }
}

WordReply UndercoverEngine::handle_guessing_phase(const std::string& player_id,
                                                  const std::string& word) {
  if (player_id != match_.undercover_player_id) {
    return {.ok = false, .reason = "not_undercover"};
  }
  match_.final_guess = word;
  resolve_round(is_secret_word(word));
  return {};
}

void UndercoverEngine::apply_outcome(RoundOutcome outcome) {
  round_points_ = std::move(outcome.round_points);
  match_.winner_is_undercover = outcome.winner_is_undercover;
  match_.finish_reason = std::move(outcome.finish_reason);
  winner_ids_ = check_for_winner(scores_, winning_score_);
  match_.state = winner_ids_.empty() ? UndercoverPhase::idle : UndercoverPhase::finished;
}

void UndercoverEngine::resolve_round(std::optional<bool> agent_guessed_correctly) {
  apply_outcome(compute_round_outcome(match_, scores_, agent_guessed_correctly));
  context_.on_state_change();
}

std::optional<GameReply> UndercoverEngine::update_settings(const nlohmann::ordered_json& settings) {
  if (match_.state != UndercoverPhase::idle) {
    return refused("game_active");
  }
  // As JavaScript's `Object.keys`, an array's keys are its indexes, never a setting.
  for (const auto& setting : settings.items()) {
    if (setting.key() != "winningScore") {
      return refused("unknown_setting");
    }
    if (!is_winning_score(setting.value())) {
      return refused("invalid_value");
    }
    winning_score_ = setting.value().get<int>();
    // An object has each key once, so this is the only change.
    context_.on_state_change();
  }
  return GameReply{};
}

std::optional<GameReply> UndercoverEngine::end_game() {
  // A game someone has won is finished, never idle.
  if (match_.state == UndercoverPhase::idle && !match_.finish_reason) {
    return refused("not_active");
  }
  match_ = UndercoverMatch{};
  clear_clues();
  scores_.clear();
  round_points_.clear();
  winner_ids_.clear();
  context_.on_state_change();
  return GameReply{};
}

std::optional<OlympicsResult> UndercoverEngine::get_olympics_result() const {
  if (winner_ids_.empty()) {
    return std::nullopt;
  }
  PodiumScores scored;
  for (const auto& [player_id, score] : scores_) {
    scored.emplace_back(context_.player_store().get_player_name(player_id), score);
  }
  const std::size_t player_count = scored.size();
  return OlympicsResult{.podium = build_podium_from_scores(std::move(scored)),
                        .player_count = player_count};
}

}  // namespace lancade
