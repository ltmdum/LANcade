#include "categoryclashshared/categoryclash-engine.hpp"

#include <algorithm>
#include <array>
#include <chrono>
#include <cstddef>
#include <cstdint>
#include <iterator>
#include <memory>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/olympics.hpp"
#include "shared/stores/category-manager.hpp"
#include "shared/stores/game-base.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/stores/session-store.hpp"
#include "shared/types.hpp"
#include "shared/utils/js-string.hpp"
#include "shared/utils/json-object.hpp"
#include "shared/utils/letters.hpp"
#include "shared/utils/locale-compare.hpp"
#include "shared/utils/normalize-word.hpp"

namespace lancade {
namespace {

/// The lifecycle stage of each phase, in `CategoryClashPhase`'s order. A Category Clash game is
/// one round.
constexpr std::array<LifecycleStage, 4> kStageByPhase{
    LifecycleStage::lobby, LifecycleStage::playing, LifecycleStage::playing,
    LifecycleStage::complete};

/**
 * @brief A refusal.
 * @param reason Why.
 * @return It.
 */
GameReply refused(std::string reason) { return {.ok = false, .reason = std::move(reason)}; }

/**
 * @brief The category a word is for: `normalizeCategory`.
 * @param category The category sent, if any.
 * @param available The round's categories: at least one, as a round of a game with categories
 * always has.
 * @return The round's category it names in any case, the round's first when none is sent, or
 * nullopt.
 */
std::optional<std::string> normalize_category(const std::optional<std::string>& category,
                                              const std::vector<std::string>& available) {
  if (!category || category->empty()) {
    return available.front();
  }
  const std::string wanted = normalize_word(*category);
  const auto match = std::ranges::find_if(
      available, [&wanted](const std::string& entry) { return normalize_word(entry) == wanted; });
  return match == available.end() ? std::nullopt : std::optional(*match);
}

/**
 * @brief Whether a list holds a value.
 * @param list The list.
 * @param value The value.
 * @return True when it does.
 */
bool contains(const std::vector<std::string>& list, std::string_view value) {
  return std::ranges::find(list, value) != list.end();
}

}  // namespace

NLOHMANN_JSON_SERIALIZE_ENUM(PlayerWordStatus, {{PlayerWordStatus::accepted, "accepted"},
                                                {PlayerWordStatus::voted_out, "voted_out"},
                                                {PlayerWordStatus::rejected, "rejected"}})

NLOHMANN_JSON_SERIALIZE_ENUM(CategoryClashPhase, {{CategoryClashPhase::idle, "idle"},
                                                  {CategoryClashPhase::active, "active"},
                                                  {CategoryClashPhase::voting, "voting"},
                                                  {CategoryClashPhase::results, "results"}})

void to_json(nlohmann::ordered_json& json, const WordEntry& word) {
  json = json_object({{"id", word.id}, {"word", word.word}, {"category", word.category}});
}

void to_json(nlohmann::ordered_json& json, const WordsByPlayerEntry& entry) {
  json = json_object(
      {{"playerId", entry.player_id}, {"playerName", entry.player_name}, {"words", entry.words}});
}

void to_json(nlohmann::ordered_json& json, const PlayerWordResult& result) {
  json = json_object({{"word", result.word},
                      {"category", nullable(result.category)},
                      {"status", result.status},
                      {"blockedByName", nullable(result.blocked_by_name)},
                      {"downvotedByNames", result.downvoted_by_names}});
}

void to_json(nlohmann::ordered_json& json, const PlayerResult& result) {
  json = json_object({{"name", result.name},
                      {"totalSubmitted", result.total_submitted},
                      {"rejected", result.rejected},
                      {"votedOut", result.voted_out},
                      {"finalScore", result.final_score},
                      {"words", result.words}});
}

void to_json(nlohmann::ordered_json& json, const CategoryClashRoundState& round) {
  json = json_object({{"id", round.id},
                      {"state", round.state},
                      {"letter", nullable(round.letter)},
                      {"letters", nullable(round.letters)},
                      {"category", nullable(round.category)},
                      {"categories", round.categories},
                      {"durationMs", nullable(round.duration_ms)},
                      {"startedAt", nullable(round.started_at)},
                      {"endsAt", nullable(round.ends_at)},
                      {"participants", round.participants},
                      {"scoresByPlayer", round.scores_by_player},
                      {"wordsByPlayer", round.words_by_player},
                      {"anonymousWords", round.anonymous_words},
                      {"votesSubmittedIds", round.votes_submitted_ids},
                      {"resultsByPlayer", nullable(round.results_by_player)},
                      {"winnerIds", round.winner_ids},
                      {"winnerNames", round.winner_names}});
}

std::optional<WordReply> refuse_if_used_before(const Session& session, std::string_view key) {
  std::string word = normalize_word(key);
  if (!session.word_reuse || !session.used_words.contains(word)) {
    return std::nullopt;
  }
  return WordReply{.ok = false, .reason = "used_in_previous_game", .blocked_word = std::move(word)};
}

void remember_used_word(Session& session, std::string_view word) {
  session.used_words.insert(normalize_word(word));
}

void forget_used_word(Session& session, std::string_view word) {
  session.used_words.erase(normalize_word(word));
}

CategoryClashEngine::CategoryClashEngine(GameContext context,
                                         CategoryManagerFactory make_category_manager,
                                         bool categoryless)
    : context_(std::move(context)),
      categoryless_(categoryless),
      category_manager_(
          make_category_manager(context_, {.on_change = [this] { context_.on_state_change(); },
                                           .can_change = [this] { return can_change(); }})) {}

const GameContext& CategoryClashEngine::context() const { return context_; }

nlohmann::ordered_json CategoryClashEngine::get_state() const {
  nlohmann::ordered_json state = build_base_state(context_, category_manager_->get_settings());
  state["round"] = round_state();
  return state;
}

LifecycleStage CategoryClashEngine::get_lifecycle_stage() const {
  return kStageByPhase.at(static_cast<std::size_t>(round_.state));
}

JoinPlayerResult CategoryClashEngine::join_player(const JoinPlayerPayload& payload) {
  JoinPlayerResult result = context_.player_store().join_player(payload);
  if (result.ok) {
    ensure_participant(result.player_id);
    context_.on_state_change();
  }
  return result;
}

std::vector<std::string> CategoryClashEngine::get_waiting_on() const {
  if (round_.state != CategoryClashPhase::voting) {
    return {};
  }
  std::vector<std::string> waiting = get_active_participants();
  std::erase_if(waiting, [this](const std::string& id) { return contains(round_.voter_ids, id); });
  return waiting;
}

bool CategoryClashEngine::remove_player(const std::string& player_id) {
  std::erase(round_.participants, player_id);
  round_.finished_by_player.erase(player_id);
  if (round_.results_by_player) {
    round_.results_by_player->erase(player_id);
  }
  if (round_.state == CategoryClashPhase::voting &&
      round_.voter_ids.size() >= get_active_participants().size()) {
    finalize_results();
  }
  return false;
}

StartRoundResult CategoryClashEngine::start_round(std::chrono::milliseconds duration) {
  round_end_timer_ = Timer();
  const std::int64_t now = context_.clock().now();
  const std::int64_t next_id = round_.id + 1;
  std::vector<std::string> categories;
  if (!categoryless_) {
    categories = category_manager_->get_selected_categories();
    if (categories.empty()) {
      categories = {"General"};
    }
  }
  RoundData data = generate_round_data();
  round_ = CategoryClashRound{};
  round_.id = next_id;
  round_.state = CategoryClashPhase::active;
  round_.letter = std::move(data.letter);
  round_.letters = std::move(data.letters);
  round_.category = categories.empty() ? std::nullopt : std::optional(categories.front());
  round_.categories = std::move(categories);
  round_.duration_ms = duration.count();
  round_.started_at = now;
  round_.ends_at = now + duration.count();
  round_.participants = context_.player_store().get_player_ids();
  round_end_timer_ = context_.clock().set_timeout([this] { move_to_voting(); },
                                                  duration + context_.client_grace());
  context_.on_state_change();
  return {.ok = true, .round_id = round_.id, .letter = round_.letter};
}

WordReply CategoryClashEngine::submit_word(const std::string& player_id, const std::string& word,
                                           const std::optional<std::string>& category) {
  if (round_.state != CategoryClashPhase::active) {
    return {.ok = false, .reason = "round_not_active"};
  }
  std::string chosen;
  if (!categoryless_) {
    auto resolved = normalize_category(category, round_.categories);
    if (!resolved) {
      return {.ok = false, .reason = "invalid_category"};
    }
    chosen = std::move(*resolved);
  }
  const std::string raw_word(js_trim(word));
  if (raw_word.empty()) {
    return {.ok = false, .reason = "empty"};
  }
  const std::string key = uppercase_word(raw_word);
  auto refusal = validate_active_word(round_, key, raw_word);
  const auto existing = std::ranges::find(round_.accepted_words, key, &AcceptedWord::key);
  const bool exists = existing != round_.accepted_words.end();
  // The word's holder, kept before the strategy may remove the word.
  const std::string holder = exists ? existing->player_id : "";
  if (!refusal && exists && holder != player_id) {
    return refuse_as_duplicate(player_id, {.word = raw_word, .category = chosen}, holder);
  }
  if (!refusal) {
    refusal = validate_submission(round_, player_id, key, chosen, exists ? &*existing : nullptr);
  }
  if (refusal) {
    store_submission(player_id,
                     {.word = raw_word, .category = chosen, .status = SubmissionStatus::invalid});
    return *refusal;
  }
  prepare_for_new_word(round_, player_id, chosen);
  // The same player giving a word again, which the strategy left in place.
  if (exists && std::ranges::find(round_.accepted_words, key, &AcceptedWord::key) !=
                    round_.accepted_words.end()) {
    return refuse_as_duplicate(player_id, {.word = raw_word, .category = chosen}, holder);
  }
  accept_word(player_id, raw_word, key, chosen);
  return {};
}

GameReply CategoryClashEngine::submit_votes(const std::string& player_id,
                                            const nlohmann::ordered_json& votes) {
  if (round_.state != CategoryClashPhase::voting) {
    return refused("not_voting");
  }
  if (!round_.submissions_by_player.contains(player_id)) {
    return refused("not_participant");
  }
  if (contains(round_.voter_ids, player_id)) {
    return refused("already_voted");
  }
  if (votes.is_array()) {
    for (const auto& word_id : votes) {
      const auto word = std::ranges::find_if(round_.accepted_words, [&word_id](const auto& entry) {
        return word_id.is_string() && word_id.get_ref<const std::string&>() == entry.id;
      });
      if (word != round_.accepted_words.end() && word->player_id != player_id &&
          !contains(word->downvoted_by, player_id)) {
        word->downvoted_by.push_back(player_id);
      }
    }
  }
  round_.voter_ids.push_back(player_id);
  context_.on_state_change();
  if (round_.voter_ids.size() >= get_active_participants().size()) {
    finalize_results();
  }
  return {};
}

std::optional<GameReply> CategoryClashEngine::finish_round(const std::string& player_id,
                                                           std::int64_t round_id) {
  if (round_.state != CategoryClashPhase::active) {
    return refused("not_active");
  }
  if (round_id != round_.id) {
    return refused("wrong_round");
  }
  ensure_participant(player_id);
  round_.finished_by_player.insert(player_id);
  if (round_.finished_by_player.size() >= round_.participants.size()) {
    move_to_voting();
  } else {
    context_.on_state_change();
  }
  return GameReply{};
}

std::optional<CategoryReply> CategoryClashEngine::select_category(const std::string& category) {
  return category_manager_->select_category(category);
}

std::optional<CategoryReply> CategoryClashEngine::select_random_category() {
  return category_manager_->select_random_category();
}

std::optional<CategoriesReply> CategoryClashEngine::select_categories(
    const std::vector<std::string>& categories) {
  return category_manager_->select_categories(categories);
}

std::optional<CategoriesReply> CategoryClashEngine::select_random_categories(
    std::optional<double> count) {
  return category_manager_->select_random_categories(count);
}

std::optional<CategoryReply> CategoryClashEngine::add_category(const std::string& category) {
  return category_manager_->add_category(category);
}

std::optional<GameReply> CategoryClashEngine::end_game() {
  if (round_.state == CategoryClashPhase::idle || round_.state == CategoryClashPhase::results) {
    return refused("not_active");
  }
  round_end_timer_ = Timer();
  round_ = CategoryClashRound{};
  context_.on_state_change();
  return GameReply{};
}

std::optional<OlympicsResult> CategoryClashEngine::get_olympics_result() const {
  // Only a round with its results has them.
  if (!round_.results_by_player) {
    return std::nullopt;
  }
  PodiumScores scored;
  for (const auto& [player_id, result] : *round_.results_by_player) {
    scored.emplace_back(context_.player_store().get_player_name(player_id), result.final_score);
  }
  const std::size_t player_count = scored.size();
  return OlympicsResult{.podium = build_podium_from_scores(std::move(scored)),
                        .player_count = player_count};
}

void CategoryClashEngine::prepare_for_new_word(CategoryClashRound& /*round*/,
                                               const std::string& /*player_id*/,
                                               const std::string& /*category*/) {}

RoundData CategoryClashEngine::generate_round_data() {
  return {.letter = random_letter(context_.random()), .letters = std::nullopt};
}

std::optional<WordReply> CategoryClashEngine::validate_active_word(
    const CategoryClashRound& round, const std::string& key,
    const std::string& /*raw_word*/) const {
  // As JavaScript's `key[0] !== letter`: a round without a letter takes no word.
  if (key.substr(0, 1) != uppercase_word(round.letter.value_or(""))) {
    return WordReply{.ok = false, .reason = "invalid_letter"};
  }
  return std::nullopt;
}

int CategoryClashEngine::score_word(const AcceptedWord& /*word*/) const { return 1; }

bool CategoryClashEngine::can_change() const {
  return round_.state != CategoryClashPhase::active && round_.state != CategoryClashPhase::voting;
}

void CategoryClashEngine::ensure_participant(const std::string& player_id) {
  if (round_.state == CategoryClashPhase::active && !contains(round_.participants, player_id)) {
    round_.participants.push_back(player_id);
  }
}

CategoryClashRoundState CategoryClashEngine::round_state() const {
  CategoryClashRoundState state;
  state.id = round_.id;
  state.state = round_.state;
  state.letter = round_.letter;
  state.letters = round_.letters;
  state.category = round_.category;
  state.categories = round_.categories;
  state.duration_ms = round_.duration_ms;
  state.started_at = round_.started_at;
  state.ends_at = round_.ends_at;
  state.participants = round_.participants;
  for (const AcceptedWord& word : round_.accepted_words) {
    state.scores_by_player[word.player_id] += score_word(word);
  }
  state.words_by_player = build_words_by_player();
  if (round_.state == CategoryClashPhase::voting) {
    state.anonymous_words.emplace();
    for (const AcceptedWord& word : round_.accepted_words) {
      state.anonymous_words->push_back(
          {.id = word.id, .word = word.word, .category = word.category});
    }
    state.votes_submitted_ids = round_.voter_ids;
  }
  // Only a round with its results has them. Copied by construction: an ordered map's entries
  // can't be assigned.
  if (round_.results_by_player) {
    state.results_by_player.emplace(*round_.results_by_player);
  }
  state.winner_ids = round_.winner_ids;
  state.winner_names = round_.winner_names;
  return state;
}

std::vector<WordsByPlayerEntry> CategoryClashEngine::build_words_by_player() const {
  std::vector<WordsByPlayerEntry> groups;
  for (const AcceptedWord& word : round_.accepted_words) {
    auto group = std::ranges::find(groups, word.player_id, &WordsByPlayerEntry::player_id);
    if (group == groups.end()) {
      groups.push_back({.player_id = word.player_id,
                        .player_name = context_.player_store().get_player_name(word.player_id),
                        .words = {}});
      group = std::prev(groups.end());
    }
    group->words.push_back({.id = word.id, .word = word.word, .category = word.category});
  }
  std::ranges::stable_sort(groups, [](const auto& a, const auto& b) {
    return locale_compare(a.player_name, b.player_name) < 0;
  });
  return groups;
}

std::vector<std::string> CategoryClashEngine::get_active_participants() const {
  std::vector<std::string> active = round_.participants;
  std::erase_if(
      active, [this](const std::string& id) { return !round_.submissions_by_player.contains(id); });
  return active;
}

void CategoryClashEngine::move_to_voting() {
  round_end_timer_ = Timer();
  round_.state = CategoryClashPhase::voting;
  round_.voter_ids.clear();
  context_.on_state_change();
  if (round_.submissions_by_player.empty()) {
    finalize_results();
  }
}

void CategoryClashEngine::store_submission(const std::string& player_id, Submission submission) {
  round_.submissions_by_player[player_id].push_back(std::move(submission));
  context_.on_state_change();
}

WordReply CategoryClashEngine::refuse_as_duplicate(const std::string& player_id,
                                                   Submission submission,
                                                   const std::string& holder) {
  submission.status = SubmissionStatus::duplicate;
  submission.blocked_by_player_id = holder;
  store_submission(player_id, std::move(submission));
  return {.ok = false,
          .reason = "duplicate",
          .blocked_by_name = context_.player_store().get_player_name(holder)};
}

void CategoryClashEngine::accept_word(const std::string& player_id, const std::string& raw_word,
                                      const std::string& key, const std::string& category) {
  // The same 16 hex digits as a player's ID: Node makes both with crypto.randomBytes(8).
  std::string word_id = create_player_id();
  round_.accepted_words.push_back({.id = word_id,
                                   .word = raw_word,
                                   .key = key,
                                   .player_id = player_id,
                                   .category = category,
                                   .downvoted_by = {},
                                   .voted_out = false,
                                   .downvoter_names = {}});
  store_submission(player_id, {.word = raw_word,
                               .category = category,
                               .status = SubmissionStatus::accepted,
                               .word_id = std::move(word_id)});
}

PlayerResult CategoryClashEngine::result_of(const std::string& player_id) const {
  const PlayerStore& players = context_.player_store();
  PlayerResult result{.name = players.get_player_name(player_id), .words = {}};
  for (const Submission& submission : round_.submissions_by_player.at(player_id)) {
    ++result.total_submitted;
    const std::optional<std::string> category =
        submission.category.empty() ? std::nullopt : std::optional(submission.category);
    if (submission.status != SubmissionStatus::accepted) {
      ++result.rejected;
      result.words.push_back({.word = submission.word,
                              .category = category,
                              .status = PlayerWordStatus::rejected,
                              .blocked_by_name = submission.blocked_by_player_id
                                                     ? std::optional(players.get_player_name(
                                                           *submission.blocked_by_player_id))
                                                     : std::nullopt,
                              .downvoted_by_names = {}});
      continue;
    }
    // A word the strategy replaced no longer counts.
    const auto word = std::ranges::find(round_.accepted_words, submission.word_id.value_or(""),
                                        &AcceptedWord::id);
    if (word == round_.accepted_words.end()) {
      continue;
    }
    if (word->voted_out) {
      ++result.voted_out;
    } else {
      result.final_score += score_word(*word);
    }
    result.words.push_back(
        {.word = submission.word,
         .category = category,
         .status = word->voted_out ? PlayerWordStatus::voted_out : PlayerWordStatus::accepted,
         .blocked_by_name = std::nullopt,
         .downvoted_by_names = word->downvoter_names});
  }
  return result;
}

void CategoryClashEngine::finalize_results() {
  const std::vector<std::string> active = get_active_participants();
  // Half the voters, rounded up, vote a word out.
  const std::size_t threshold = (std::max<std::size_t>(active.size(), 1) + 1) / 2;
  for (AcceptedWord& word : round_.accepted_words) {
    word.downvoter_names.clear();
    for (const std::string& voter : word.downvoted_by) {
      word.downvoter_names.push_back(context_.player_store().get_player_name(voter));
    }
    word.voted_out = word.downvoted_by.size() >= threshold;
  }
  PlayerResults results;
  for (const std::string& player_id : active) {
    results[player_id] = result_of(player_id);
  }
  // Every player with the highest final score shares the win, ties included.
  int max_score = -1;
  round_.winner_ids.clear();
  for (const auto& [player_id, result] : results) {
    if (result.final_score > max_score) {
      max_score = result.final_score;
      round_.winner_ids.clear();
    }
    if (result.final_score == max_score) {
      round_.winner_ids.push_back(player_id);
    }
  }
  round_.winner_names.clear();
  for (const std::string& player_id : round_.winner_ids) {
    round_.winner_names.push_back(context_.player_store().get_player_name(player_id));
  }
  round_.results_by_player = std::move(results);
  round_.state = CategoryClashPhase::results;
  context_.on_state_change();
}

}  // namespace lancade
