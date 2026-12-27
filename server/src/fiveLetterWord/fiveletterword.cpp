#include "fiveLetterWord/fiveletterword.hpp"

#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "fiveLetterWord/scoring.hpp"
#include "fiveLetterWord/word-list.hpp"
#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/stores/game-base.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"
#include "shared/utils/js-string.hpp"
#include "shared/utils/json-object.hpp"
#include "shared/utils/normalize-word.hpp"
#include "shared/utils/word-list.hpp"

namespace lancade {
namespace {

/// How many guesses each player has: the rows of their grid.
constexpr std::size_t kMaxRows = 6;

/// How long the others guess on after the first solve, unless the Game Master sets another.
constexpr int kDefaultGracePeriodSeconds = 60;

/// The shortest and longest grace period the Game Master may set, in seconds.
constexpr int kShortestGracePeriodSeconds = 15;
constexpr int kLongestGracePeriodSeconds = 300;

/// Where the session remembers the secret words used.
constexpr std::string_view kUsedWordsKey = "fiveletterword:used-words";

/// The lifecycle stage of each step, in `FiveLetterWordStep`'s order.
constexpr std::array<LifecycleStage, 4> kStageByStep{LifecycleStage::lobby, LifecycleStage::playing,
                                                     LifecycleStage::playing,
                                                     LifecycleStage::complete};

/**
 * @brief Whether a round is under way: being guessed, or in its grace period.
 * @param step Where the round is.
 * @return True when it is.
 */
bool under_way(FiveLetterWordStep step) {
  return step == FiveLetterWordStep::active || step == FiveLetterWordStep::grace;
}

/**
 * @brief A refused guess.
 * @param reason Why.
 * @return It.
 */
WordReply refused_word(std::string reason) { return {.ok = false, .reason = std::move(reason)}; }

/**
 * @brief Whether a setting is a grace period the Game Master may set.
 * @param value The setting.
 * @return True for a whole number of seconds from 15 to 300.
 */
bool is_grace_period(const nlohmann::ordered_json& value) {
  if (!value.is_number()) {
    return false;
  }
  const auto seconds = value.get<double>();
  return std::trunc(seconds) == seconds && seconds >= kShortestGracePeriodSeconds &&
         seconds <= kLongestGracePeriodSeconds;
}

/**
 * @brief Whether a guess moves a letter the player has found in place, which hard mode refuses.
 * @param player The player's grid.
 * @param word The guess, a word from the list.
 * @return True when any earlier guess had a letter in place that this one doesn't.
 */
bool moves_found_letter(const PlayerGameState& player, std::string_view word) {
  return std::ranges::any_of(player.grid, [word](const PlayerGridRow& row) {
    for (std::size_t i = 0; i < row.letters.size(); ++i) {
      if (row.letters[i] == LetterStatus::correct && word[i] != row.word[i]) {
        return true;
      }
    }
    return false;
  });
}

/**
 * @brief The best guess anyone has made on each row: the most letters in place, then the most
 * elsewhere in the word; the first player's on a tie.
 * @param players Every player's grid.
 * @return One per row of the longest grid.
 */
std::vector<RowBestResult> compute_row_bests(const std::vector<PlayerGameState>& players) {
  std::size_t rows = 0;
  for (const PlayerGameState& player : players) {
    rows = std::max(rows, player.grid.size());
  }
  std::vector<RowBestResult> bests;
  for (std::size_t row = 0; row < rows; ++row) {
    RowBestResult best{.letters = std::vector(kWordLength, LetterStatus::absent),
                       .green_count = 0,
                       .yellow_count = 0};
    for (const PlayerGameState& player : players) {
      if (row >= player.grid.size()) {
        continue;
      }
      const std::vector<LetterStatus>& letters = player.grid[row].letters;
      const auto green = static_cast<int>(std::ranges::count(letters, LetterStatus::correct));
      const auto yellow = static_cast<int>(std::ranges::count(letters, LetterStatus::present));
      if (green > best.green_count || (green == best.green_count && yellow > best.yellow_count)) {
        best = {.letters = letters, .green_count = green, .yellow_count = yellow};
      }
    }
    bests.push_back(std::move(best));
  }
  return bests;
}

}  // namespace

NLOHMANN_JSON_SERIALIZE_ENUM(FiveLetterWordStep, {{FiveLetterWordStep::idle, "idle"},
                                                  {FiveLetterWordStep::active, "active"},
                                                  {FiveLetterWordStep::grace, "grace"},
                                                  {FiveLetterWordStep::finished, "finished"}})

void to_json(nlohmann::ordered_json& json, const PlayerGridRow& row) {
  json = json_object({{"word", row.word}, {"letters", row.letters}});
}

void to_json(nlohmann::ordered_json& json, const PlayerGameState& player) {
  json = json_object({{"playerId", player.player_id},
                      {"playerName", player.player_name},
                      {"grid", player.grid},
                      {"solved", player.solved}});
}

void to_json(nlohmann::ordered_json& json, const RowBestResult& best) {
  json = json_object({{"letters", best.letters},
                      {"greenCount", best.green_count},
                      {"yellowCount", best.yellow_count}});
}

void to_json(nlohmann::ordered_json& json, const PlayerFinishInfo& finish) {
  json = json_object({{"playerId", finish.player_id},
                      {"playerName", finish.player_name},
                      {"solvedAtRow", nullable(finish.solved_at_row)},
                      {"solved", finish.solved}});
}

void to_json(nlohmann::ordered_json& json, const FiveLetterWordMatchState& match) {
  json = json_object({{"id", match.id},
                      {"state", match.state},
                      {"playerStates", match.player_states},
                      {"rowBests", match.row_bests},
                      {"targetWord", nullable(match.target_word)},
                      {"winnerId", nullable(match.winner_id)},
                      {"winnerName", nullable(match.winner_name)},
                      {"graceEndsAt", nullable(match.grace_ends_at)},
                      {"finishOrder", match.finish_order}});
}

FiveLetterWordGame::FiveLetterWordGame(GameContext context)
    : context_(std::move(context)),
      valid_words_(&load_valid_guesses(context_.word_lists())),
      answer_words_(&load_answer_words(context_.word_lists())),
      grace_period_seconds_(kDefaultGracePeriodSeconds) {}

nlohmann::ordered_json FiveLetterWordGame::get_state() const {
  nlohmann::ordered_json state =
      build_base_state(context_, {.categories = {}, .selected_category = ""});
  state["gameSettings"] = json_object(
      {{"hardMode", hard_mode_ ? 1 : 0}, {"gracePeriodSeconds", grace_period_seconds_}});
  state["match"] = build_match_state();
  return state;
}

LifecycleStage FiveLetterWordGame::get_lifecycle_stage() const {
  return kStageByStep.at(static_cast<std::size_t>(match_.state));
}

JoinPlayerResult FiveLetterWordGame::join_player(const JoinPlayerPayload& payload) {
  JoinPlayerResult result = context_.player_store().join_player(payload);
  if (result.ok) {
    context_.on_state_change();
  }
  return result;
}

std::vector<std::string> FiveLetterWordGame::get_waiting_on() const { return {}; }

bool FiveLetterWordGame::remove_player(const std::string& /*player_id*/) { return false; }

StartRoundResult FiveLetterWordGame::start_round(std::chrono::milliseconds /*duration*/) {
  if (under_way(match_.state)) {
    return {.ok = false};
  }
  const PlayerStore& players = context_.player_store();
  nlohmann::ordered_map<std::string, PlayerGameState> player_states;
  for (const std::string& id : players.get_player_ids()) {
    player_states.emplace(id, PlayerGameState{.player_id = id,
                                              .player_name = players.get_player_name(id),
                                              .grid = {},
                                              .solved = false});
  }
  std::vector<std::string>& used = context_.session().remembered[std::string(kUsedWordsKey)];
  std::string target = select_random_word(*answer_words_, used, context_.random());
  used.push_back(target);
  match_ = FiveLetterWordMatch{.id = match_.id + 1,
                               .state = FiveLetterWordStep::active,
                               .target_word = std::move(target),
                               .player_states = std::move(player_states),
                               .winner_id = std::nullopt,
                               .grace_ends_at = std::nullopt,
                               .finish_order = {}};
  context_.on_state_change();
  return {.ok = true, .round_id = match_.id};
}

WordReply FiveLetterWordGame::submit_word(const std::string& player_id, const std::string& word,
                                          const std::optional<std::string>& /*category*/) {
  if (!under_way(match_.state)) {
    return refused_word("round_not_active");
  }
  const auto found = match_.player_states.find(player_id);
  if (!context_.player_store().has_player(player_id) || found == match_.player_states.end()) {
    return refused_word("not_player");
  }
  PlayerGameState& player = found->second;
  const std::string guess = uppercase_word(word);
  if (auto reason = refuse_guess(player, guess)) {
    return refused_word(std::move(*reason));
  }
  GuessResult result = evaluate_guess(guess, match_.target_word);
  player.grid.push_back({.word = guess, .letters = result.letters});
  if (std::cmp_equal(result.correct_count, kWordLength)) {
    solved(player);
  } else if (player.grid.size() >= kMaxRows && all_done()) {
    end_round();
  } else {
    context_.on_state_change();
  }
  return {.ok = true, .result = std::move(result)};
}

std::optional<GameReply> FiveLetterWordGame::end_game() {
  if (!under_way(match_.state)) {
    return GameReply{.ok = false, .reason = "not_active"};
  }
  end_round();
  return GameReply{};
}

std::optional<GameReply> FiveLetterWordGame::update_settings(
    const nlohmann::ordered_json& settings) {
  if (under_way(match_.state)) {
    return GameReply{.ok = false, .reason = "game_active"};
  }
  if (const auto* hard_mode = json_field(settings, "hardMode"); hard_mode != nullptr) {
    if (*hard_mode == 1) {
      hard_mode_ = true;
    } else if (*hard_mode == 0) {
      hard_mode_ = false;
    }
  }
  if (const auto* grace = json_field(settings, "gracePeriodSeconds");
      grace != nullptr && is_grace_period(*grace)) {
    grace_period_seconds_ = grace->get<int>();
  }
  context_.on_state_change();
  return GameReply{};
}

std::optional<OlympicsResult> FiveLetterWordGame::get_olympics_result() const {
  if (match_.state != FiveLetterWordStep::finished) {
    return std::nullopt;
  }
  // Everyone in the finish order played the round, and nobody is ejected mid-round.
  const PlayerStore& players = context_.player_store();
  std::vector<std::string> solvers;
  std::vector<std::string> others;
  for (const FiveLetterWordFinish& finish : match_.finish_order) {
    (finish.solved_at_row ? solvers : others).push_back(players.get_player_name(finish.player_id));
  }
  if (solvers.empty()) {
    return std::nullopt;
  }
  constexpr std::size_t kPlaces = 3;
  OlympicsResult result{.podium = {}, .player_count = players.get_player_ids().size()};
  for (std::size_t place = 0; place < std::min(solvers.size(), kPlaces); ++place) {
    result.podium.push_back({solvers[place]});
  }
  if (solvers.size() < kPlaces && !others.empty()) {
    result.podium.push_back(std::move(others));
  }
  return result;
}

std::optional<std::string> FiveLetterWordGame::refuse_guess(const PlayerGameState& player,
                                                            const std::string& word) const {
  if (player.solved) {
    return "already_solved";
  }
  if (player.grid.size() >= kMaxRows) {
    return "out_of_guesses";
  }
  if (js_length(word) != kWordLength) {
    return "invalid_length";
  }
  if (std::ranges::find(*valid_words_, word) == valid_words_->end()) {
    return "invalid_word";
  }
  if (hard_mode_ && moves_found_letter(player, word)) {
    return "hard_mode_wrong_position";
  }
  return std::nullopt;
}

void FiveLetterWordGame::solved(PlayerGameState& player) {
  player.solved = true;
  match_.finish_order.push_back(
      {.player_id = player.player_id, .solved_at_row = player.grid.size()});
  if (match_.winner_id) {
    if (all_done()) {
      end_round();
    } else {
      context_.on_state_change();
    }
    return;
  }
  match_.winner_id = player.player_id;
  if (all_done()) {
    // As in Node, anyone who ran out of guesses before stays out of the finish order.
    match_.state = FiveLetterWordStep::finished;
  } else {
    match_.state = FiveLetterWordStep::grace;
    start_grace_period();
  }
  context_.on_state_change();
}

bool FiveLetterWordGame::all_done() const {
  return std::ranges::all_of(match_.player_states, [](const auto& entry) {
    return entry.second.solved || entry.second.grid.size() >= kMaxRows;
  });
}

void FiveLetterWordGame::finish_unsolved() {
  for (const auto& [id, player] : match_.player_states) {
    if (!player.solved) {
      match_.finish_order.push_back({.player_id = id, .solved_at_row = std::nullopt});
    }
  }
}

void FiveLetterWordGame::end_round() {
  grace_timer_ = Timer();
  finish_unsolved();
  match_.state = FiveLetterWordStep::finished;
  match_.grace_ends_at = std::nullopt;
  context_.on_state_change();
}

void FiveLetterWordGame::start_grace_period() {
  const std::chrono::milliseconds grace = std::chrono::seconds(grace_period_seconds_);
  match_.grace_ends_at = context_.clock().now() + grace.count();
  grace_timer_ = context_.clock().set_timeout([this] { end_round(); }, grace);
}

FiveLetterWordMatchState FiveLetterWordGame::build_match_state() const {
  FiveLetterWordMatchState shown{.id = match_.id,
                                 .state = match_.state,
                                 .player_states = {},
                                 .row_bests = {},
                                 .target_word = std::nullopt,
                                 .winner_id = match_.winner_id,
                                 .winner_name = std::nullopt,
                                 .grace_ends_at = match_.grace_ends_at,
                                 .finish_order = {}};
  for (const auto& [id, player] : match_.player_states) {
    shown.player_states.push_back(player);
  }
  shown.row_bests = compute_row_bests(shown.player_states);
  // The grace period starts with the first solve, so the word is shown from then on.
  if (match_.state == FiveLetterWordStep::grace || match_.state == FiveLetterWordStep::finished) {
    shown.target_word = match_.target_word;
  }
  if (match_.winner_id) {
    shown.winner_name = context_.player_store().get_player_name(*match_.winner_id);
  }
  for (const FiveLetterWordFinish& finish : match_.finish_order) {
    // Everyone in the finish order played the round.
    shown.finish_order.push_back(
        {.player_id = finish.player_id,
         .player_name = match_.player_states.at(finish.player_id).player_name,
         .solved_at_row = finish.solved_at_row,
         .solved = finish.solved_at_row.has_value()});
  }
  return shown;
}

}  // namespace lancade
