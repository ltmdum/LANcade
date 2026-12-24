#include "telepathy/telepathy.hpp"

#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <nlohmann/json.hpp>
#include <numeric>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/stores/game-base.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"
#include "shared/utils/json-object.hpp"

namespace lancade {
namespace {

/// How many cards the deck holds: 1 to 100.
constexpr int kTotalCards = 100;

/// The fewest players a level is dealt to.
constexpr std::size_t kMinPlayers = 2;

/// The lifecycle stage of each phase, in `TelepathyPhase`'s order. Each level is a round.
constexpr std::array<LifecycleStage, 5> kStageByPhase{
    LifecycleStage::lobby, LifecycleStage::playing, LifecycleStage::between_rounds,
    LifecycleStage::between_rounds, LifecycleStage::complete};

/**
 * @brief A number as JavaScript writes it: a whole number without a decimal point.
 * @param value The number.
 * @return Its JSON.
 */
nlohmann::ordered_json js_number(double value) {
  if (std::trunc(value) == value && std::abs(value) <= static_cast<double>(kMaxSafeInteger)) {
    return static_cast<std::int64_t>(value);
  }
  return value;
}

/**
 * @brief A refusal.
 * @param reason Why.
 * @return It.
 */
GameReply refused(std::string reason) { return {.ok = false, .reason = std::move(reason)}; }

}  // namespace

NLOHMANN_JSON_SERIALIZE_ENUM(TelepathyPhase, {{TelepathyPhase::idle, "idle"},
                                              {TelepathyPhase::playing, "playing"},
                                              {TelepathyPhase::round_complete, "round_complete"},
                                              {TelepathyPhase::lost, "lost"},
                                              {TelepathyPhase::won, "won"}})

void to_json(nlohmann::ordered_json& json, const TelepathyLossDetails& details) {
  json = json_object({{"placedByPlayerId", details.placed_by_player_id},
                      {"placedCard", details.placed_card},
                      {"blockedByPlayerId", details.blocked_by_player_id},
                      {"blockedCard", details.blocked_card},
                      {"placedByName", details.placed_by_name},
                      {"blockedByName", details.blocked_by_name},
                      {"round", details.round}});
}

void to_json(nlohmann::ordered_json& json, const TelepathyGameState& state) {
  json = json_object({{"phase", state.phase},
                      {"round", state.round},
                      {"targetRound", state.target_round},
                      {"lastPlaced", nullable(state.last_placed)},
                      {"totalPlaced", state.total_placed},
                      {"totalCardsInRound", state.total_cards_in_round},
                      {"hands", nullable(state.hands)},
                      {"lossDetails", nullable(state.loss_details)}});
}

TelepathyGame::TelepathyGame(GameContext context) : context_(std::move(context)) {}

nlohmann::ordered_json TelepathyGame::get_state() const {
  const PlayerStore& players = context_.player_store();
  TelepathyGameState shown = state_;
  if (state_.phase == TelepathyPhase::playing) {
    shown.hands.emplace(hands_);
  }
  if (shown.loss_details) {
    shown.loss_details->placed_by_name =
        players.get_player_name(shown.loss_details->placed_by_player_id);
    shown.loss_details->blocked_by_name =
        players.get_player_name(shown.loss_details->blocked_by_player_id);
    shown.loss_details->round = state_.round;
  }
  nlohmann::ordered_json state = build_base_state(context_);
  state["gameSettings"] = json_object({{"startingRound", js_number(starting_round())}});
  state["telepathy"] = shown;
  return state;
}

LifecycleStage TelepathyGame::get_lifecycle_stage() const {
  return kStageByPhase.at(static_cast<std::size_t>(state_.phase));
}

JoinPlayerResult TelepathyGame::join_player(const JoinPlayerPayload& payload) {
  JoinPlayerResult result = context_.player_store().join_player(payload);
  if (result.ok) {
    context_.on_state_change();
  }
  return result;
}

std::vector<std::string> TelepathyGame::get_waiting_on() const { return {}; }

bool TelepathyGame::remove_player(const std::string& /*player_id*/) { return false; }

StartRoundResult TelepathyGame::start_round(std::chrono::milliseconds /*duration*/) {
  if (context_.player_store().get_player_ids().size() < kMinPlayers) {
    return {.ok = false};
  }
  state_.target_round = compute_target_round();
  const double round =
      std::max(1.0, std::min(starting_round(), static_cast<double>(state_.target_round)));
  deal(static_cast<int>(std::floor(round)));
  context_.on_state_change();
  return {};
}

std::optional<GameReply> TelepathyGame::handle_action(const std::string& player_id,
                                                      const nlohmann::ordered_json& action) {
  const nlohmann::ordered_json* type = json_field(action, "type");
  if (type != nullptr && *type == "place") {
    return place(player_id);
  }
  if (type != nullptr && *type == "progress") {
    return progress();
  }
  return refused("unknown_action");
}

std::optional<GameReply> TelepathyGame::update_settings(const nlohmann::ordered_json& settings) {
  const nlohmann::ordered_json* starting = json_field(settings, "startingRound");
  if (starting != nullptr && starting->is_number()) {
    starting_round_ = std::max(1.0, starting->get<double>());
    context_.on_state_change();
  }
  return GameReply{};
}

std::optional<GameReply> TelepathyGame::end_game() {
  state_ = TelepathyGameState{};
  hands_.clear();
  context_.on_state_change();
  return GameReply{};
}

double TelepathyGame::starting_round() const {
  if (starting_round_) {
    return *starting_round_;
  }
  const auto players = static_cast<double>(context_.player_store().get_player_ids().size());
  return std::max(2.0, 10.0 - players);
}

int TelepathyGame::compute_target_round() const {
  // Never 0 players: a level is dealt to 2 or more, and ejecting below 2 ends the game.
  const std::size_t players =
      std::max<std::size_t>(context_.player_store().get_player_ids().size(), 1);
  return kTotalCards / static_cast<int>(players);
}

void TelepathyGame::deal(int round) {
  std::vector<int> deck(kTotalCards);
  std::iota(deck.begin(), deck.end(), 1);
  for (std::size_t i = deck.size() - 1; i > 0; --i) {
    const auto j = static_cast<std::size_t>(context_.random().next() * static_cast<double>(i + 1));
    std::swap(deck[i], deck[j]);
  }
  hands_.clear();
  std::size_t dealt = 0;
  for (const PlayerInfo& player : context_.player_store().list_players()) {
    std::vector<int>& hand = hands_[player.id];
    for (int i = 0; i < round && dealt < deck.size(); ++i) {
      hand.push_back(deck[dealt++]);
    }
    std::ranges::sort(hand);
  }
  state_.round = round;
  state_.loss_details.reset();
  state_.last_placed.reset();
  state_.total_placed = 0;
  state_.total_cards_in_round = static_cast<int>(hands_.size()) * round;
  state_.phase = TelepathyPhase::playing;
}

GameReply TelepathyGame::place(const std::string& player_id) {
  if (state_.phase != TelepathyPhase::playing) {
    return refused("not_playing");
  }
  const auto hand = hands_.find(player_id);
  if (hand == hands_.end() || hand->second.empty()) {
    return refused("no_cards");
  }
  const int placed = hand->second.front();
  std::optional<std::string> blocked_by;
  int blocked_card = std::numeric_limits<int>::max();
  for (const auto& [id, other] : hands_) {
    if (id != player_id && !other.empty() && other.front() < placed &&
        other.front() < blocked_card) {
      blocked_by = id;
      blocked_card = other.front();
    }
  }
  if (blocked_by) {
    state_.phase = TelepathyPhase::lost;
    // The names and level are filled in as the state is sent.
    state_.loss_details = TelepathyLossDetails{.placed_by_player_id = player_id,
                                               .placed_by_name = {},
                                               .placed_card = placed,
                                               .blocked_by_player_id = *blocked_by,
                                               .blocked_by_name = {},
                                               .blocked_card = blocked_card,
                                               .round = 0};
    context_.on_state_change();
    return refused("round_lost");
  }
  hand->second.erase(hand->second.begin());
  state_.last_placed = placed;
  ++state_.total_placed;
  if (state_.total_placed >= state_.total_cards_in_round) {
    state_.phase =
        state_.round >= state_.target_round ? TelepathyPhase::won : TelepathyPhase::round_complete;
  }
  context_.on_state_change();
  return {};
}

GameReply TelepathyGame::progress() {
  if (state_.phase != TelepathyPhase::lost && state_.phase != TelepathyPhase::round_complete) {
    return refused("not_lost");
  }
  const int next =
      state_.phase == TelepathyPhase::round_complete ? state_.round + 1 : state_.round - 1;
  state_.target_round = compute_target_round();
  deal(std::max(1, std::min(next, state_.target_round)));
  context_.on_state_change();
  return {};
}

}  // namespace lancade
