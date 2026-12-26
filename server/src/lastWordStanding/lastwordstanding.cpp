#include "lastWordStanding/lastwordstanding.hpp"

#include <algorithm>
#include <array>
#include <chrono>
#include <cstddef>
#include <cstdint>
#include <iterator>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/olympics.hpp"
#include "shared/stores/game-base.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"
#include "shared/utils/json-object.hpp"
#include "shared/utils/letters.hpp"
#include "shared/utils/normalize-word.hpp"

namespace lancade {
namespace {

/// The lifecycle stage of each phase, in `LastWordStandingPhase`'s order. A game is one match.
constexpr std::array<LifecycleStage, 5> kStageByPhase{
    LifecycleStage::lobby, LifecycleStage::playing, LifecycleStage::playing,
    LifecycleStage::complete, LifecycleStage::playing};

/// The shortest last chance.
constexpr std::chrono::milliseconds kShortestLastChance{1000};

/**
 * @brief A refusal.
 * @param reason Why.
 * @return It.
 */
GameReply refused(std::string reason) { return {.ok = false, .reason = std::move(reason)}; }

/**
 * @brief A word's refusal.
 * @param reason Why.
 * @return It.
 */
WordReply word_refused(std::string reason) { return {.ok = false, .reason = std::move(reason)}; }

/**
 * @brief Whether a list of players has one.
 * @param ids The players' IDs.
 * @param id The player's ID.
 * @return True when it has.
 */
bool contains(const std::vector<std::string>& ids, std::string_view id) {
  return std::ranges::find(ids, id) != ids.end();
}

}  // namespace

NLOHMANN_JSON_SERIALIZE_ENUM(LastWordStandingPhase,
                             {{LastWordStandingPhase::idle, "idle"},
                              {LastWordStandingPhase::active, "active"},
                              {LastWordStandingPhase::voting, "voting"},
                              {LastWordStandingPhase::finished, "finished"},
                              {LastWordStandingPhase::revival_ready, "revival-ready"}})

void to_json(nlohmann::ordered_json& json, const UsedWord& word) {
  json = json_object({{"word", word.word}, {"playerId", word.player_id}});
}

void to_json(nlohmann::ordered_json& json, const LastOutcome& outcome) {
  json = json_object({{"playerId", outcome.player_id},
                      {"word", nullable(outcome.word)},
                      {"outcome", outcome.outcome},
                      {"lastChance", outcome.last_chance}});
}

void to_json(nlohmann::ordered_json& json, const VotesInfo& votes) {
  json = json_object({{"submittedIds", votes.submitted_ids},
                      {"rejectCount", votes.reject_count},
                      {"acceptCount", votes.accept_count},
                      {"totalEligible", votes.total_eligible},
                      {"voteEndsAt", nullable(votes.vote_ends_at)}});
}

void to_json(nlohmann::ordered_json& json, const LastWordStandingRevival& revival) {
  json = json_object({{"id", revival.id},
                      {"wordNumber", revival.word_number},
                      {"revivedPlayerIds", revival.revived_player_ids}});
}

void to_json(nlohmann::ordered_json& json, const LastWordStandingMatchState& match) {
  json = json_object({{"id", match.id},
                      {"state", match.state},
                      {"category", nullable(match.category)},
                      {"timeLimitMs", nullable(match.time_limit_ms)},
                      {"order", match.order},
                      {"activePlayerIds", match.active_player_ids},
                      {"eliminatedPlayerIds", match.eliminated_player_ids},
                      {"currentPlayerId", nullable(match.current_player_id)},
                      {"currentLetter", nullable(match.current_letter)},
                      {"lastChance", match.last_chance},
                      {"turnStartedAt", nullable(match.turn_started_at)},
                      {"turnEndsAt", nullable(match.turn_ends_at)},
                      {"pendingWord", nullable(match.pending_word)},
                      {"votes", nullable(match.votes)},
                      {"usedWords", match.used_words},
                      {"lastOutcome", nullable(match.last_outcome)},
                      {"scores", match.scores},
                      {"winnerId", nullable(match.winner_id)},
                      {"winnerIds", match.winner_ids},
                      {"winnerNames", match.winner_names},
                      {"lastRevival", nullable(match.last_revival)},
                      {"revivalReadyPlayerIds", match.revival_ready_player_ids}});
}

LastWordStandingGame::LastWordStandingGame(GameContext context)
    : context_(std::move(context)),
      category_manager_(context_.session().categories, context_.random(),
                        {.on_change = [this] { context_.on_state_change(); },
                         .can_change = [this] { return can_change(); }}) {}

nlohmann::ordered_json LastWordStandingGame::get_state() const {
  const LastWordStandingMatchState& kept = match_;
  LastWordStandingMatchState shown = kept;
  if (match_.state == LastWordStandingPhase::voting) {
    VotesInfo votes;
    for (const auto& [voter, rejects] : match_.votes_by_player) {
      votes.submitted_ids.push_back(voter);
      ++(rejects ? votes.reject_count : votes.accept_count);
    }
    votes.total_eligible = eligible_voters().size();
    votes.vote_ends_at = match_.vote_ends_at;
    shown.votes = std::move(votes);
  }
  for (const std::string& id : match_.winner_ids) {
    shown.winner_names.push_back(context_.player_store().get_player_name(id));
  }
  nlohmann::ordered_json state = build_base_state(context_, category_manager_.get_settings());
  state["match"] = shown;
  return state;
}

LifecycleStage LastWordStandingGame::get_lifecycle_stage() const {
  return kStageByPhase.at(static_cast<std::size_t>(match_.state));
}

JoinPlayerResult LastWordStandingGame::join_player(const JoinPlayerPayload& payload) {
  JoinPlayerResult result = context_.player_store().join_player(payload);
  if (result.ok) {
    context_.on_state_change();
  }
  return result;
}

std::vector<std::string> LastWordStandingGame::get_waiting_on() const {
  if (match_.state != LastWordStandingPhase::revival_ready || !match_.last_revival) {
    return {};
  }
  std::vector<std::string> waiting;
  std::ranges::copy_if(
      match_.last_revival->revived_player_ids, std::back_inserter(waiting),
      [this](const std::string& id) { return !contains(match_.revival_ready_player_ids, id); });
  return waiting;
}

bool LastWordStandingGame::remove_player(const std::string& player_id) {
  std::vector<std::string>& order = match_.order;
  if (const auto found = std::ranges::find(order, player_id); found != order.end()) {
    const auto index = static_cast<std::size_t>(found - order.begin());
    order.erase(found);
    if (index <= match_.current_index) {
      match_.current_index =
          (match_.current_index + order.size() - 1) % std::max<std::size_t>(order.size(), 1);
    }
  }
  std::erase(match_.active_player_ids, player_id);
  std::erase(match_.eliminated_player_ids, player_id);
  std::erase(match_.revival_ready_player_ids, player_id);
  match_.scores.erase(player_id);
  if (match_.state != LastWordStandingPhase::revival_ready || !match_.last_revival) {
    return false;
  }
  std::vector<std::string>& revived = match_.last_revival->revived_player_ids;
  std::erase(revived, player_id);
  if (match_.active_player_ids.empty()) {
    finish_match({});
  } else if (match_.revival_ready_player_ids.size() >= revived.size()) {
    advance_to_next_player();
  }
  return false;
}

StartRoundResult LastWordStandingGame::start_round(std::chrono::milliseconds duration) {
  if (!can_change()) {
    return {.ok = false};
  }
  std::vector<std::string> order = context_.player_store().get_player_ids();
  for (std::size_t left = order.size(); left > 1; --left) {
    const auto pick =
        static_cast<std::size_t>(context_.random().next() * static_cast<double>(left));
    std::swap(order[left - 1], order[pick]);
  }
  const int id = match_.id + 1;
  match_ = LastWordStandingMatch{};
  match_.id = id;
  match_.category = category_manager_.get_settings().selected_category;
  match_.time_limit_ms = duration.count();
  for (const std::string& player : order) {
    match_.scores[player] = 0;
  }
  // The host starts a match only with players.
  match_.current_player_id = order.front();
  match_.active_player_ids = order;
  match_.order = std::move(order);
  start_turn(duration);
  context_.on_state_change();
  return {};
}

WordReply LastWordStandingGame::submit_word(const std::string& player_id, const std::string& word,
                                            const std::optional<std::string>& /*category*/) {
  if (match_.state == LastWordStandingPhase::revival_ready) {
    return uppercase_word(word) == "READY" ? ready_for_revival(player_id)
                                           : word_refused("invalid_command");
  }
  if (match_.state != LastWordStandingPhase::active) {
    return word_refused("round_not_active");
  }
  if (player_id != match_.current_player_id) {
    return word_refused("not_turn");
  }
  const std::int64_t now = context_.clock().now();
  // The turn's timer can fall due after its end, on a busy server.
  if (now > match_.turn_ends_at.value_or(now)) {
    time_out();
    return word_refused("time_up");
  }
  // The route has trimmed the word, and refused an empty one.
  const std::string key = uppercase_word(word);
  if (key.substr(0, 1) != match_.current_letter.value_or("")) {
    return word_refused("invalid_letter");
  }
  if (match_.used_word_keys.contains(key)) {
    return word_refused("duplicate");
  }
  const Session& session = context_.session();
  if (session.word_reuse && session.used_words.contains(normalize_word(word))) {
    return word_refused("used_in_previous_game");
  }
  match_.used_word_keys.insert(key);
  match_.pending_word = UsedWord{.word = word, .player_id = player_id};
  match_.state = LastWordStandingPhase::voting;
  match_.votes_by_player.clear();
  turn_timer_.cancel();
  // Everyone else in the match votes, for as long as a turn: a match is played by 2 or more.
  match_.vote_ends_at = now + turn_length().count();
  vote_timer_ = context_.clock().set_timeout([this] { time_out_vote(); }, turn_length());
  context_.on_state_change();
  return {};
}

GameReply LastWordStandingGame::submit_votes(const std::string& player_id,
                                             const nlohmann::ordered_json& votes) {
  if (match_.state != LastWordStandingPhase::voting) {
    return refused("not_voting");
  }
  if (!contains(match_.order, player_id) || player_id == match_.current_player_id) {
    return refused("not_eligible");
  }
  if (match_.votes_by_player.find(player_id) != match_.votes_by_player.end()) {
    return refused("already_voted");
  }
  const nlohmann::ordered_json* decision = json_field(votes, "decision");
  const nlohmann::ordered_json& vote = decision != nullptr ? *decision : votes;
  if (vote != "accept" && vote != "reject") {
    return refused("invalid_vote");
  }
  match_.votes_by_player[player_id] = vote == "reject";
  const std::size_t eligible = eligible_voters().size();
  if (match_.votes_by_player.size() >= eligible) {
    settle_vote(eligible);
  }
  context_.on_state_change();
  return {};
}

std::optional<CategoryReply> LastWordStandingGame::select_category(const std::string& category) {
  return category_manager_.select_category(category);
}

std::optional<CategoryReply> LastWordStandingGame::select_random_category() {
  return category_manager_.select_random_category();
}

std::optional<CategoryReply> LastWordStandingGame::add_category(const std::string& category) {
  return category_manager_.add_category(category);
}

std::optional<GameReply> LastWordStandingGame::end_game() {
  if (match_.state == LastWordStandingPhase::idle ||
      match_.state == LastWordStandingPhase::finished) {
    return refused("not_active");
  }
  turn_timer_.cancel();
  vote_timer_.cancel();
  match_ = LastWordStandingMatch{};
  context_.on_state_change();
  return GameReply{};
}

std::optional<OlympicsResult> LastWordStandingGame::get_olympics_result() const {
  if (match_.state != LastWordStandingPhase::finished || match_.winner_ids.empty()) {
    return std::nullopt;
  }
  PodiumScores scored;
  for (const std::string& id : match_.order) {
    scored.emplace_back(context_.player_store().get_player_name(id), score_of(id));
  }
  return OlympicsResult{.podium = build_podium_from_scores(std::move(scored)),
                        .player_count = match_.order.size()};
}

std::chrono::milliseconds LastWordStandingGame::turn_length() const {
  return std::chrono::milliseconds(match_.time_limit_ms.value_or(0));
}

bool LastWordStandingGame::can_change() const {
  return match_.state != LastWordStandingPhase::active &&
         match_.state != LastWordStandingPhase::voting;
}

std::vector<std::string> LastWordStandingGame::eligible_voters() const {
  std::vector<std::string> voters;
  std::ranges::copy_if(match_.order, std::back_inserter(voters),
                       [this](const std::string& id) { return id != match_.current_player_id; });
  return voters;
}

int LastWordStandingGame::score_of(const std::string& player_id) const {
  const auto found = match_.scores.find(player_id);
  return found != match_.scores.end() ? found->second : 0;
}

void LastWordStandingGame::finish_match(std::vector<std::string> winner_ids) {
  match_.state = LastWordStandingPhase::finished;
  match_.winner_id =
      winner_ids.empty() ? std::nullopt : std::optional<std::string>(winner_ids.front());
  match_.current_player_id = match_.winner_id;
  match_.winner_ids = std::move(winner_ids);
  match_.current_letter.reset();
  match_.pending_word.reset();
  match_.votes_by_player.clear();
  turn_timer_.cancel();
  context_.on_state_change();
}

bool LastWordStandingGame::finish_if_strictly_ahead() {
  if (match_.active_player_ids.size() != 1) {
    return false;
  }
  const std::string sole = match_.active_player_ids.front();
  int highest_out = -1;
  for (const std::string& id : match_.eliminated_player_ids) {
    highest_out = std::max(highest_out, score_of(id));
  }
  if (score_of(sole) <= highest_out) {
    return false;
  }
  finish_match({sole});
  return true;
}

WordReply LastWordStandingGame::ready_for_revival(const std::string& player_id) {
  if (!match_.last_revival || !contains(match_.last_revival->revived_player_ids, player_id)) {
    return word_refused("not_revived");
  }
  if (contains(match_.revival_ready_player_ids, player_id)) {
    return word_refused("already_ready");
  }
  const std::size_t revived = match_.last_revival->revived_player_ids.size();
  match_.revival_ready_player_ids.push_back(player_id);
  if (match_.revival_ready_player_ids.size() >= revived) {
    advance_to_next_player();
  } else {
    context_.on_state_change();
  }
  return {};
}

void LastWordStandingGame::start_turn(std::chrono::milliseconds duration) {
  const std::int64_t now = context_.clock().now();
  match_.state = LastWordStandingPhase::active;
  match_.current_letter = random_letter(context_.random());
  match_.turn_started_at = now;
  match_.turn_ends_at = now + duration.count();
  turn_timer_ = context_.clock().set_timeout([this] { time_out(); }, duration);
}

void LastWordStandingGame::advance_to_next_player() {
  const std::vector<std::string>& order = match_.order;
  std::size_t index = match_.current_index;
  for (std::size_t step = 0; step < order.size(); ++step) {
    index = (index + 1) % order.size();
    if (contains(match_.active_player_ids, order[index])) {
      match_.current_index = index;
      match_.current_player_id = order[index];
      match_.last_chance = false;
      match_.pending_word.reset();
      match_.votes_by_player.clear();
      start_turn(turn_length());
      context_.on_state_change();
      return;
    }
  }
}

void LastWordStandingGame::eliminate_current(std::string outcome) {
  // Only a turn or a vote ends this way, so there is a current player, and they are still in.
  const std::string out = match_.current_player_id.value_or("");
  std::erase(match_.active_player_ids, out);
  match_.eliminated_player_ids.push_back(out);
  match_.last_outcome = LastOutcome{
      .player_id = out,
      .word = match_.pending_word ? std::optional(match_.pending_word->word) : std::nullopt,
      .outcome = std::move(outcome),
      .last_chance = match_.last_chance};
  match_.last_chance = false;
  match_.pending_word.reset();
  match_.votes_by_player.clear();
  turn_timer_.cancel();
  if (!match_.active_player_ids.empty()) {
    if (!finish_if_strictly_ahead()) {
      advance_to_next_player();
    }
    return;
  }
  // No one made it through the word: everyone out on the same score comes back, the player
  // going out among them, and each must say they're ready before the next letter is dealt.
  const int score = score_of(out);
  for (const std::string& id : std::vector(match_.eliminated_player_ids)) {
    if (score_of(id) == score) {
      std::erase(match_.eliminated_player_ids, id);
      match_.active_player_ids.push_back(id);
    }
  }
  match_.last_revival = LastWordStandingRevival{.id = next_revival_id_++,
                                                .word_number = score + 1,
                                                .revived_player_ids = match_.active_player_ids};
  match_.state = LastWordStandingPhase::revival_ready;
  match_.revival_ready_player_ids.clear();
  match_.current_player_id.reset();
  match_.current_letter.reset();
  match_.turn_started_at.reset();
  match_.turn_ends_at.reset();
  context_.on_state_change();
}

void LastWordStandingGame::time_out() {
  // The timer runs only during a turn: a word, the match's end or the game's end cancels it.
  eliminate_current("timeout");
  context_.on_state_change();
}

void LastWordStandingGame::time_out_vote() {
  // The timer runs only during a vote: settling it or the game's end cancels it.
  settle_vote(match_.votes_by_player.size());
  context_.on_state_change();
}

void LastWordStandingGame::settle_vote(std::size_t out_of) {
  const auto rejects = static_cast<std::size_t>(
      std::ranges::count_if(match_.votes_by_player, [](const auto& vote) { return vote.second; }));
  // A vote is always on a word.
  const UsedWord word = match_.pending_word.value_or(UsedWord{});
  // A tie rejects the word: its player implicitly accepts their own word.
  if (out_of > 0 && 2 * rejects >= out_of) {
    reject_word(word);
  } else {
    accept_word(word);
  }
}

void LastWordStandingGame::accept_word(const UsedWord& word) {
  vote_timer_.cancel();
  context_.session().used_words.insert(normalize_word(word.word));
  match_.used_words.push_back(word);
  ++match_.scores[word.player_id];
  match_.last_outcome = LastOutcome{.player_id = word.player_id,
                                    .word = word.word,
                                    .outcome = "accepted",
                                    .last_chance = match_.last_chance};
  match_.last_chance = false;
  match_.pending_word.reset();
  match_.votes_by_player.clear();
  if (match_.active_player_ids.size() == 1) {
    // The last player in has a word accepted: they win.
    finish_match({word.player_id});
  } else {
    advance_to_next_player();
  }
}

void LastWordStandingGame::reject_word(const UsedWord& word) {
  vote_timer_.cancel();
  match_.last_outcome = LastOutcome{.player_id = word.player_id,
                                    .word = word.word,
                                    .outcome = "rejected",
                                    .last_chance = match_.last_chance};
  if (match_.last_chance) {
    eliminate_current("rejected");
    return;
  }
  // A last chance, in half the time.
  match_.last_chance = true;
  match_.pending_word.reset();
  match_.votes_by_player.clear();
  start_turn(std::max(kShortestLastChance, (turn_length() + std::chrono::milliseconds{1}) / 2));
  context_.on_state_change();
}

}  // namespace lancade
