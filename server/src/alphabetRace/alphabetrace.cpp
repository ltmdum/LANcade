#include "alphabetRace/alphabetrace.hpp"

#include <algorithm>
#include <array>
#include <chrono>
#include <cstddef>
#include <iterator>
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
#include "shared/utils/js-string.hpp"
#include "shared/utils/json-object.hpp"
#include "shared/utils/letters.hpp"
#include "shared/utils/normalize-word.hpp"
#include "shared/utils/random.hpp"

namespace lancade {
namespace {

/// The lifecycle stage of each phase, in `AlphabetRacePhase`'s order. A game is one race.
constexpr std::array<LifecycleStage, 4> kStageByPhase{
    LifecycleStage::lobby, LifecycleStage::playing, LifecycleStage::playing,
    LifecycleStage::complete};

}  // namespace

NLOHMANN_JSON_SERIALIZE_ENUM(AlphabetRacePhase, {{AlphabetRacePhase::idle, "idle"},
                                                 {AlphabetRacePhase::racing, "racing"},
                                                 {AlphabetRacePhase::voting, "voting"},
                                                 {AlphabetRacePhase::finished, "finished"}})

void to_json(nlohmann::ordered_json& json, const AlphabetRaceMatchState& match) {
  json = json_object({{"id", match.id},
                      {"state", match.state},
                      {"category", nullable(match.category)},
                      {"letterSequence", match.letter_sequence},
                      {"currentLetterIndex", match.current_letter_index},
                      {"currentLetter", nullable(match.current_letter)},
                      {"submittedWord", nullable(match.submitted_word)},
                      {"submittedBy", nullable(match.submitted_by)},
                      {"submittedByName", nullable(match.submitted_by_name)},
                      {"voteTimeoutMs", match.vote_timeout_ms},
                      {"voteEndsAt", nullable(match.vote_ends_at)},
                      {"votesAccept", match.votes_accept},
                      {"votesReject", match.votes_reject},
                      {"votedPlayerIds", match.voted_player_ids},
                      {"eligibleVoterCount", match.eligible_voter_count},
                      {"scores", match.scores},
                      {"ineligiblePlayerIds", match.ineligible_player_ids},
                      {"completedCount", match.completed_count},
                      {"participants", match.participants},
                      {"winnerIds", match.winner_ids},
                      {"winnerNames", match.winner_names}});
}

AlphabetRaceGame::AlphabetRaceGame(GameContext context)
    : context_(std::move(context)),
      category_manager_(context_.session().categories, context_.random(),
                        {.on_change = [this] { context_.on_state_change(); },
                         .can_change = [this] { return can_change(); }}) {}

nlohmann::ordered_json AlphabetRaceGame::get_state() const {
  const AlphabetRaceMatchState& kept = match_;
  AlphabetRaceMatchState shown = kept;
  if (!match_.letter_sequence.empty()) {
    shown.current_letter = match_.letter_sequence.at(match_.current_letter_index);
  }
  if (match_.submitted_by) {
    shown.submitted_by_name = context_.player_store().get_player_name(*match_.submitted_by);
  }
  for (const auto& [voter, rejects] : match_.votes_by_player) {
    shown.voted_player_ids.push_back(voter);
    ++(rejects ? shown.votes_reject : shown.votes_accept);
  }
  if (match_.state == AlphabetRacePhase::voting) {
    shown.eligible_voter_count = eligible_voters().size();
  }
  std::ranges::copy_if(match_.participants, std::back_inserter(shown.ineligible_player_ids),
                       [this](const std::string& id) { return match_.penalized.contains(id); });
  for (const std::string& id : match_.winner_ids) {
    shown.winner_names.push_back(context_.player_store().get_player_name(id));
  }
  nlohmann::ordered_json state = build_base_state(context_, category_manager_.get_settings());
  state["match"] = shown;
  return state;
}

LifecycleStage AlphabetRaceGame::get_lifecycle_stage() const {
  return kStageByPhase.at(static_cast<std::size_t>(match_.state));
}

JoinPlayerResult AlphabetRaceGame::join_player(const JoinPlayerPayload& payload) {
  JoinPlayerResult result = context_.player_store().join_player(payload);
  if (result.ok) {
    context_.on_state_change();
  }
  return result;
}

std::vector<std::string> AlphabetRaceGame::get_waiting_on() const { return {}; }

bool AlphabetRaceGame::remove_player(const std::string& /*player_id*/) { return false; }

StartRoundResult AlphabetRaceGame::start_round(std::chrono::milliseconds duration) {
  if (!can_change()) {
    return {.ok = false};
  }
  std::vector<std::string> letters;
  for (const char letter : kAlphabet) {
    letters.emplace_back(1, letter);
  }
  shuffle(letters, context_.random());
  const int id = match_.id + 1;
  match_ = AlphabetRaceMatch{};
  match_.id = id;
  match_.state = AlphabetRacePhase::racing;
  match_.category = category_manager_.get_settings().selected_category;
  match_.letter_sequence = std::move(letters);
  match_.vote_timeout_ms = duration.count();
  match_.participants = context_.player_store().get_player_ids();
  for (const std::string& player : match_.participants) {
    match_.scores[player] = 0;
  }
  context_.on_state_change();
  return {.ok = true, .round_id = id};
}

WordReply AlphabetRaceGame::submit_word(const std::string& player_id, const std::string& word,
                                        const std::optional<std::string>& /*category*/) {
  if (match_.state != AlphabetRacePhase::racing) {
    return {.ok = false, .reason = "not_racing"};
  }
  if (std::ranges::find(match_.participants, player_id) == match_.participants.end()) {
    return {.ok = false, .reason = "not_participant"};
  }
  if (match_.penalized.contains(player_id)) {
    return {.ok = false, .reason = "ineligible"};
  }
  // The route has trimmed the word, and refused an empty one.
  if (js_first_to_upper_case(word) != match_.letter_sequence.at(match_.current_letter_index)) {
    return {.ok = false, .reason = "invalid_letter"};
  }
  const Session& session = context_.session();
  if (session.word_reuse && session.used_words.contains(normalize_word(word))) {
    return {.ok = false, .reason = "used_in_previous_game"};
  }
  match_.submitted_word = word;
  match_.submitted_by = player_id;
  match_.state = AlphabetRacePhase::voting;
  // Everyone else racing votes, until the race's duration runs out.
  match_.vote_ends_at = context_.clock().now() + match_.vote_timeout_ms;
  // The timer runs only during the vote: settling it, skipping the letter or ending the game
  // cancels it.
  vote_timer_ = context_.clock().set_timeout([this] { settle_vote(); },
                                             std::chrono::milliseconds(match_.vote_timeout_ms));
  context_.on_state_change();
  return {};
}

GameReply AlphabetRaceGame::submit_votes(const std::string& player_id,
                                         const nlohmann::ordered_json& votes) {
  if (match_.state != AlphabetRacePhase::voting) {
    return {.ok = false, .reason = "not_voting"};
  }
  const std::vector<std::string> voters = eligible_voters();
  if (std::ranges::find(voters, player_id) == voters.end()) {
    return {.ok = false, .reason = "not_eligible"};
  }
  if (match_.votes_by_player.find(player_id) != match_.votes_by_player.end()) {
    return {.ok = false, .reason = "already_voted"};
  }
  const nlohmann::ordered_json* decision = json_field(votes, "decision");
  const nlohmann::ordered_json& vote = decision != nullptr ? *decision : votes;
  if (vote != "accept" && vote != "reject") {
    return {.ok = false, .reason = "invalid_vote"};
  }
  match_.votes_by_player[player_id] = vote == "reject";
  if (match_.votes_by_player.size() >= voters.size()) {
    settle_vote();
  }
  context_.on_state_change();
  return {};
}

std::optional<CategoryReply> AlphabetRaceGame::select_category(const std::string& category) {
  return category_manager_.select_category(category);
}

std::optional<CategoryReply> AlphabetRaceGame::select_random_category() {
  return category_manager_.select_random_category();
}

std::optional<CategoryReply> AlphabetRaceGame::add_category(const std::string& category) {
  return category_manager_.add_category(category);
}

std::optional<GameReply> AlphabetRaceGame::end_game() {
  if (can_change()) {
    return GameReply{.ok = false, .reason = "not_active"};
  }
  vote_timer_.cancel();
  match_ = AlphabetRaceMatch{};
  context_.on_state_change();
  return GameReply{};
}

std::optional<GameReply> AlphabetRaceGame::handle_action(const std::string& /*player_id*/,
                                                         const nlohmann::ordered_json& action) {
  // JavaScript's `typeof` calls an array an object.
  if (!action.is_object() && !action.is_array()) {
    return GameReply{.ok = false, .reason = "invalid_action"};
  }
  const nlohmann::ordered_json* type = json_field(action, "type");
  if (type == nullptr || *type != "skipLetter") {
    return GameReply{.ok = false, .reason = "unknown_action"};
  }
  if (can_change()) {
    return GameReply{.ok = false, .reason = "not_active"};
  }
  advance_to_next_letter();
  return GameReply{};
}

std::optional<OlympicsResult> AlphabetRaceGame::get_olympics_result() const {
  if (match_.state != AlphabetRacePhase::finished) {
    return std::nullopt;
  }
  PodiumScores scored;
  for (const auto& [id, score] : match_.scores) {
    scored.emplace_back(context_.player_store().get_player_name(id), score);
  }
  const std::size_t players = scored.size();
  return OlympicsResult{.podium = build_podium_from_scores(std::move(scored)),
                        .player_count = players};
}

bool AlphabetRaceGame::can_change() const {
  return match_.state != AlphabetRacePhase::racing && match_.state != AlphabetRacePhase::voting;
}

std::vector<std::string> AlphabetRaceGame::eligible_voters() const {
  std::vector<std::string> voters;
  std::ranges::copy_if(match_.participants, std::back_inserter(voters),
                       [this](const std::string& id) { return id != match_.submitted_by; });
  return voters;
}

void AlphabetRaceGame::clear_submission() {
  match_.submitted_word.reset();
  match_.submitted_by.reset();
  match_.votes_by_player.clear();
  match_.vote_ends_at.reset();
  vote_timer_.cancel();
}

void AlphabetRaceGame::advance_to_next_letter() {
  clear_submission();
  ++match_.completed_count;
  if (match_.completed_count >= kAlphabet.size()) {
    finish_race();
    return;
  }
  ++match_.current_letter_index;
  match_.penalized.clear();
  match_.state = AlphabetRacePhase::racing;
  context_.on_state_change();
}

void AlphabetRaceGame::finish_race() {
  match_.state = AlphabetRacePhase::finished;
  // Every player racing has a score, in the race's order.
  int best = 0;
  for (const auto& entry : match_.scores) {
    best = std::max(best, entry.second);
  }
  for (const auto& [id, score] : match_.scores) {
    if (score == best) {
      match_.winner_ids.push_back(id);
    }
  }
  context_.on_state_change();
}

void AlphabetRaceGame::settle_vote() {
  const std::size_t cast = match_.votes_by_player.size();
  const auto rejects = static_cast<std::size_t>(
      std::ranges::count_if(match_.votes_by_player, [](const auto& vote) { return vote.second; }));
  if (cast > 0 && 2 * rejects >= cast) {
    reject_word();
  } else {
    accept_word();
  }
}

void AlphabetRaceGame::accept_word() {
  // A vote is always on a word, sent by a player racing.
  ++match_.scores[match_.submitted_by.value_or("")];
  context_.session().used_words.insert(normalize_word(match_.submitted_word.value_or("")));
  advance_to_next_letter();
}

void AlphabetRaceGame::reject_word() {
  match_.penalized.insert(match_.submitted_by.value_or(""));
  clear_submission();
  match_.state = AlphabetRacePhase::racing;
  // Node lifts them only in a race of 2 or more, which every race is.
  const auto can_send = std::ranges::count_if(match_.participants, [this](const std::string& id) {
    return !match_.penalized.contains(id);
  });
  if (can_send <= 1) {
    match_.penalized.clear();
  }
  context_.on_state_change();
}

}  // namespace lancade
