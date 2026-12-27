#include "tradingExchange/tradingexchange.hpp"

#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <functional>
#include <map>
#include <nlohmann/json.hpp>
#include <optional>
#include <ranges>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/cards.hpp"
#include "shared/cards/deck.hpp"
#include "shared/olympics.hpp"
#include "shared/stores/game-base.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"
#include "shared/utils/js-number.hpp"
#include "shared/utils/json-object.hpp"
#include "shared/utils/random.hpp"
#include "tradingExchange/matching.hpp"

namespace lancade {
namespace {

/// The other side of every settlement trade, as the frontend reads it.
constexpr std::string_view kExchangeId = "__exchange__";

/// The exchange's name in the trades.
constexpr std::string_view kExchangeName = "Exchange";

/// The lifecycle stage of each phase, in `TradingExchangePhase`'s order. A game is one round.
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
 * @brief A price that may be empty, as JavaScript writes it.
 * @param value The price, or nullopt.
 * @return Its JSON, or `null`.
 */
nlohmann::ordered_json nullable_number(const std::optional<double>& value) {
  return value ? js_number(*value) : nlohmann::ordered_json(nullptr);
}

/**
 * @brief An action's price, as the action sends it.
 * @param action The action.
 * @param key Which price.
 * @return It, or nullopt when it isn't a number.
 */
std::optional<double> price_of(const nlohmann::ordered_json& action, std::string_view key) {
  const nlohmann::ordered_json* price = json_field(action, key);
  if (price == nullptr || !price->is_number()) {
    return std::nullopt;
  }
  return price->get<double>();
}

/**
 * @brief A setting's value, when it is a whole number in range.
 * @param value The value sent.
 * @param min The least it may be.
 * @param max The most it may be.
 * @return It, or nullopt.
 */
std::optional<int> whole_number_in(const nlohmann::ordered_json& value, int min, int max) {
  if (!value.is_number()) {
    return std::nullopt;
  }
  const auto number = value.get<double>();
  if (std::trunc(number) != number || number < min || number > max) {
    return std::nullopt;
  }
  return static_cast<int>(number);
}

}  // namespace

NLOHMANN_JSON_SERIALIZE_ENUM(TradingExchangePhase, {{TradingExchangePhase::idle, "idle"},
                                                    {TradingExchangePhase::auction, "auction"},
                                                    {TradingExchangePhase::trading, "trading"},
                                                    {TradingExchangePhase::finished, "finished"}})

void to_json(nlohmann::ordered_json& json, const TradingExchangeOrder& order) {
  json = json_object({{"playerId", order.player_id},
                      {"playerName", order.player_name},
                      {"bid", nullable_number(order.bid)},
                      {"offer", nullable_number(order.offer)}});
}

void to_json(nlohmann::ordered_json& json, const TradingExchangeTrade& trade) {
  json = json_object({{"buyerId", trade.buyer_id},
                      {"buyerName", trade.buyer_name},
                      {"sellerId", trade.seller_id},
                      {"sellerName", trade.seller_name},
                      {"price", js_number(trade.price)},
                      {"timestamp", trade.timestamp}});
}

void to_json(nlohmann::ordered_json& json, const TradingExchangeLeaderboardEntry& entry) {
  json = json_object({{"playerId", entry.player_id},
                      {"playerName", entry.player_name},
                      {"pnl", js_number(entry.pnl)}});
}

void to_json(nlohmann::ordered_json& json, const TradingExchangeMatchState& state) {
  json = json_object({{"id", state.id},
                      {"state", state.state},
                      {"cardsPerPlayer", state.cards_per_player},
                      {"inactivityTimeoutMs", state.inactivity_timeout_ms},
                      {"autoSubmitMs", state.auto_submit_ms},
                      {"playerCards", state.player_cards},
                      {"revealedCardCount", state.revealed_card_count},
                      {"currentRound", state.current_round},
                      {"totalRounds", state.total_rounds},
                      {"orders", state.orders},
                      {"trades", state.trades},
                      {"roundEndsAt", nullable(state.round_ends_at)},
                      {"autoSubmitEndsAt", state.auto_submit_ends_at},
                      {"participants", state.participants},
                      {"auctionSubmittedIds", state.auction_submitted_ids},
                      {"winnerIds", state.winner_ids},
                      {"winnerNames", state.winner_names},
                      {"leaderboard", nullable(state.leaderboard)},
                      {"trueValue", nullable(state.true_value)}});
}

TradingExchangeGame::TradingExchangeGame(GameContext context) : context_(std::move(context)) {}

nlohmann::ordered_json TradingExchangeGame::get_state() const {
  nlohmann::ordered_json state = build_base_state(context_);
  state["gameSettings"] =
      json_object({{"cardsPerPlayer", cards_per_player_}, {"autoSubmitMs", auto_submit_ms_}});
  state["exchange"] = match_state();
  return state;
}

LifecycleStage TradingExchangeGame::get_lifecycle_stage() const {
  return kStageByPhase.at(static_cast<std::size_t>(match_.state));
}

JoinPlayerResult TradingExchangeGame::join_player(const JoinPlayerPayload& payload) {
  JoinPlayerResult result = context_.player_store().join_player(payload);
  if (result.ok) {
    context_.on_state_change();
  }
  return result;
}

std::vector<std::string> TradingExchangeGame::get_waiting_on() const {
  if (match_.state != TradingExchangePhase::auction) {
    return {};
  }
  std::vector<std::string> waiting;
  for (const std::string& id : match_.participants) {
    if (std::ranges::find(match_.auction_submitted_ids, id) == match_.auction_submitted_ids.end()) {
      waiting.push_back(id);
    }
  }
  return waiting;
}

bool TradingExchangeGame::remove_player(const std::string& player_id) {
  std::erase(match_.participants, player_id);
  match_.orders.erase(player_id);
  clear_auto_submit_timer(player_id);
  // As Node: an ejected player who sent auction orders still counts as having sent them.
  if (match_.state == TradingExchangePhase::auction &&
      match_.auction_submitted_ids.size() >= match_.participants.size()) {
    end_auction();
  }
  return false;
}

StartRoundResult TradingExchangeGame::start_round(std::chrono::milliseconds duration) {
  if (get_lifecycle_stage() == LifecycleStage::playing) {
    return {.ok = false};
  }
  std::vector<std::string> player_ids = context_.player_store().get_player_ids();
  std::vector<Card> deck = create_deck();
  shuffle(deck, context_.random());
  const auto cards_per_player = static_cast<std::size_t>(cards_per_player_);
  if (player_ids.size() * cards_per_player > deck.size()) {
    return {.ok = false};
  }
  Hands hands = deal_cards(deck, player_ids, cards_per_player);
  int true_value = 0;
  for (const auto& [id, hand] : hands) {
    for (const Card& card : hand) {
      true_value += card.value;
    }
  }
  match_ = Match{.id = match_.id + 1,
                 .state = TradingExchangePhase::auction,
                 .cards_per_player = cards_per_player_,
                 .inactivity_timeout = duration,
                 .auto_submit_ms = auto_submit_ms_,
                 .player_cards = std::move(hands),
                 .revealed_card_count = 0,
                 .current_round = 0,
                 .total_rounds = cards_per_player_ + 1,
                 .orders = {},
                 .trades = {},
                 .round_ends_at = std::nullopt,
                 .auto_submit_ends_at = {},
                 .participants = std::move(player_ids),
                 .auction_submitted_ids = {},
                 .winner_ids = {},
                 .leaderboard = std::nullopt,
                 .true_value = true_value};
  context_.on_state_change();
  return {};
}

std::optional<GameReply> TradingExchangeGame::handle_action(const std::string& player_id,
                                                            const nlohmann::ordered_json& action) {
  const nlohmann::ordered_json* type = json_field(action, "type");
  if (type == nullptr || *type != "submit_orders") {
    return refused("unknown_action");
  }
  const auto bid = price_of(action, "bid");
  const auto offer = price_of(action, "offer");
  if (!bid || !offer) {
    return refused("invalid_payload");
  }
  const double whole_bid = std::floor(*bid);
  const double whole_offer = std::floor(*offer);
  if (whole_bid < 0 || whole_offer < 0) {
    return refused("negative_value");
  }
  if (whole_bid >= whole_offer) {
    return refused("bid_must_be_less_than_offer");
  }
  if (match_.state == TradingExchangePhase::auction) {
    return submit_auction_orders(player_id, whole_bid, whole_offer);
  }
  return submit_trading_orders(player_id, whole_bid, whole_offer);
}

std::optional<GameReply> TradingExchangeGame::update_settings(
    const nlohmann::ordered_json& settings) {
  if (get_lifecycle_stage() == LifecycleStage::playing) {
    return refused("game_active");
  }
  bool changed = false;
  // As Node, settings before a refused one stay changed.
  for (const auto& setting : settings.items()) {
    std::optional<int> value;
    if (setting.key() == "cardsPerPlayer") {
      value = whole_number_in(setting.value(), 1, 13);
      cards_per_player_ = value.value_or(cards_per_player_);
    } else if (setting.key() == "autoSubmitMs") {
      value = whole_number_in(setting.value(), 0, 60000);
      auto_submit_ms_ = value.value_or(auto_submit_ms_);
    } else {
      return refused("unknown_setting");
    }
    if (!value) {
      return refused("invalid_value");
    }
    changed = true;
  }
  if (changed) {
    context_.on_state_change();
  }
  return GameReply{};
}

std::optional<GameReply> TradingExchangeGame::end_game() {
  if (get_lifecycle_stage() != LifecycleStage::playing) {
    return refused("not_active");
  }
  clear_timers();
  match_ = Match{};
  context_.on_state_change();
  return GameReply{};
}

std::optional<OlympicsResult> TradingExchangeGame::get_olympics_result() const {
  // Only a finished game has a leaderboard.
  if (!match_.leaderboard) {
    return std::nullopt;
  }
  const PlayerStore& players = context_.player_store();
  PodiumScores scored;
  for (const TradingExchangeLeaderboardEntry& entry : *match_.leaderboard) {
    // A player ejected since is named by their ID.
    scored.emplace_back(players.has_player(entry.player_id)
                            ? players.get_player_name(entry.player_id)
                            : entry.player_id,
                        entry.pnl);
  }
  const std::size_t player_count = scored.size();
  return OlympicsResult{.podium = build_podium_from_scores(std::move(scored)),
                        .player_count = player_count};
}

GameReply TradingExchangeGame::submit_auction_orders(const std::string& player_id, double bid,
                                                     double offer) {
  if (std::ranges::find(match_.participants, player_id) == match_.participants.end()) {
    return refused("not_participant");
  }
  const std::int64_t now = context_.clock().now();
  match_.orders[player_id] = {.bid = bid, .offer = offer, .bid_ts = now, .offer_ts = now};
  if (std::ranges::find(match_.auction_submitted_ids, player_id) ==
      match_.auction_submitted_ids.end()) {
    match_.auction_submitted_ids.push_back(player_id);
  }
  if (match_.auction_submitted_ids.size() >= match_.participants.size()) {
    end_auction();
  }
  context_.on_state_change();
  return {};
}

GameReply TradingExchangeGame::submit_trading_orders(const std::string& player_id, double bid,
                                                     double offer) {
  if (match_.state != TradingExchangePhase::trading) {
    return refused("not_trading");
  }
  if (std::ranges::find(match_.participants, player_id) == match_.participants.end()) {
    return refused("not_participant");
  }
  clear_auto_submit_timer(player_id);
  const std::int64_t now = context_.clock().now();
  match_.orders[player_id] = {.bid = bid, .offer = offer, .bid_ts = now, .offer_ts = now};
  bool traded = false;
  if (const auto trade = match_bid_against_offers(bid, player_id, open_orders(false))) {
    record_trade(*trade);
    traded = true;
  }
  if (const auto trade = match_offer_against_bids(offer, player_id, open_orders(true))) {
    record_trade(*trade);
    traded = true;
  }
  if (traded) {
    reset_inactivity_timer();
  }
  context_.on_state_change();
  return {};
}

void TradingExchangeGame::end_auction() {
  for (const MatchResult& trade : match_auction(open_orders(true), open_orders(false))) {
    record_trade(trade);
  }
  start_trading_round();
  for (const auto& [player_id, order] : match_.orders) {
    if (!order.bid || !order.offer) {
      start_auto_submit_timer(player_id);
    }
  }
}

void TradingExchangeGame::record_trade(const MatchResult& trade) {
  match_.trades.push_back({.buyer_id = trade.buyer_id,
                           .seller_id = trade.seller_id,
                           .price = trade.price,
                           .timestamp = context_.clock().now()});
  match_.orders.at(trade.buyer_id).bid.reset();
  start_auto_submit_timer(trade.buyer_id);
  match_.orders.at(trade.seller_id).offer.reset();
  start_auto_submit_timer(trade.seller_id);
}

std::vector<OrderEntry> TradingExchangeGame::open_orders(bool bids) const {
  std::vector<OrderEntry> entries;
  for (const auto& [player_id, order] : match_.orders) {
    const std::optional<double>& price = bids ? order.bid : order.offer;
    if (price) {
      entries.push_back({.player_id = player_id,
                         .price = *price,
                         .timestamp = bids ? order.bid_ts : order.offer_ts});
    }
  }
  return entries;
}

void TradingExchangeGame::start_trading_round() {
  match_.state = TradingExchangePhase::trading;
  ++match_.current_round;
  if (match_.current_round > 1) {
    match_.revealed_card_count = std::min(match_.current_round - 1, match_.cards_per_player);
  }
  reset_inactivity_timer();
}

void TradingExchangeGame::reset_inactivity_timer() {
  match_.round_ends_at = context_.clock().now() + match_.inactivity_timeout.count();
  inactivity_timer_ =
      context_.clock().set_timeout([this] { handle_round_timeout(); }, match_.inactivity_timeout);
}

void TradingExchangeGame::handle_round_timeout() {
  match_.round_ends_at.reset();
  if (match_.current_round >= match_.total_rounds) {
    finish_game();
    return;
  }
  start_trading_round();
  context_.on_state_change();
}

void TradingExchangeGame::finish_game() {
  clear_timers();
  match_.state = TradingExchangePhase::finished;
  match_.round_ends_at.reset();
  match_.revealed_card_count = match_.cards_per_player;
  const std::int64_t now = context_.clock().now();
  const auto true_value = static_cast<double>(match_.true_value);
  for (const auto& [player_id, position] : net_positions()) {
    const bool exchange_buys = position > 0;
    const Trade settlement{.buyer_id = exchange_buys ? std::string(kExchangeId) : player_id,
                           .seller_id = exchange_buys ? player_id : std::string(kExchangeId),
                           .price = true_value,
                           .timestamp = now};
    for (int i = 0; i < std::abs(position); ++i) {
      match_.trades.push_back(settlement);
    }
  }
  match_.leaderboard = calculate_leaderboard();
  match_.winner_ids.clear();
  for (const TradingExchangeLeaderboardEntry& entry : *match_.leaderboard) {
    if (entry.pnl == match_.leaderboard->front().pnl) {
      match_.winner_ids.push_back(entry.player_id);
    }
  }
  context_.on_state_change();
}

nlohmann::ordered_map<std::string, int> TradingExchangeGame::net_positions() const {
  nlohmann::ordered_map<std::string, int> positions;
  for (const std::string& id : match_.participants) {
    positions[id] = 0;
  }
  for (const Trade& trade : match_.trades) {
    if (trade.buyer_id != kExchangeId) {
      ++positions[trade.buyer_id];
    }
    if (trade.seller_id != kExchangeId) {
      --positions[trade.seller_id];
    }
  }
  return positions;
}

std::vector<TradingExchangeLeaderboardEntry> TradingExchangeGame::calculate_leaderboard() const {
  std::map<std::string, double> pnl;
  for (const Trade& trade : match_.trades) {
    if (trade.buyer_id != kExchangeId) {
      pnl[trade.buyer_id] -= trade.price;
    }
    if (trade.seller_id != kExchangeId) {
      pnl[trade.seller_id] += trade.price;
    }
  }
  std::vector<TradingExchangeLeaderboardEntry> leaderboard;
  leaderboard.reserve(match_.participants.size());
  for (const std::string& id : match_.participants) {
    leaderboard.push_back({.player_id = id,
                           .player_name = context_.player_store().get_player_name(id),
                           .pnl = pnl[id]});
  }
  std::ranges::stable_sort(leaderboard, std::greater<>(), &TradingExchangeLeaderboardEntry::pnl);
  return leaderboard;
}

void TradingExchangeGame::start_auto_submit_timer(const std::string& player_id) {
  if (match_.auto_submit_ms <= 0 || match_.state != TradingExchangePhase::trading) {
    return;
  }
  clear_auto_submit_timer(player_id);
  const std::chrono::milliseconds wait(match_.auto_submit_ms);
  match_.auto_submit_ends_at[player_id] = context_.clock().now() + wait.count();
  auto_submit_timers_[player_id] =
      context_.clock().set_timeout([this, player_id] { handle_auto_submit(player_id); }, wait);
}

void TradingExchangeGame::clear_auto_submit_timer(const std::string& player_id) {
  auto_submit_timers_.erase(player_id);
  match_.auto_submit_ends_at.erase(player_id);
}

void TradingExchangeGame::clear_timers() {
  inactivity_timer_.cancel();
  auto_submit_timers_.clear();
  match_.auto_submit_ends_at.clear();
}

void TradingExchangeGame::handle_auto_submit(const std::string& player_id) {
  clear_auto_submit_timer(player_id);
  const Order& order = match_.orders.at(player_id);
  const double bid = order.bid ? *order.bid : last_trade_price(player_id, true);
  const double offer = order.offer ? *order.offer : last_trade_price(player_id, false);
  submit_trading_orders(player_id, bid, offer);
}

double TradingExchangeGame::last_trade_price(const std::string& player_id, bool buying) const {
  const auto trade =
      std::ranges::find_if(match_.trades | std::views::reverse, [&](const Trade& candidate) {
        return (buying ? candidate.buyer_id : candidate.seller_id) == player_id;
      });
  return buying ? std::floor(trade->price) : std::ceil(trade->price);
}

TradingExchangeMatchState TradingExchangeGame::match_state() const {
  const PlayerStore& players = context_.player_store();
  TradingExchangeMatchState shown{.id = match_.id,
                                  .state = match_.state,
                                  .cards_per_player = match_.cards_per_player,
                                  .inactivity_timeout_ms = match_.inactivity_timeout.count(),
                                  .auto_submit_ms = match_.auto_submit_ms,
                                  .player_cards = match_.player_cards,
                                  .revealed_card_count = match_.revealed_card_count,
                                  .current_round = match_.current_round,
                                  .total_rounds = match_.total_rounds,
                                  .orders = {},
                                  .trades = {},
                                  .round_ends_at = match_.round_ends_at,
                                  .auto_submit_ends_at = match_.auto_submit_ends_at,
                                  .participants = match_.participants,
                                  .auction_submitted_ids = match_.auction_submitted_ids,
                                  .winner_ids = match_.winner_ids,
                                  .winner_names = {},
                                  .leaderboard = match_.leaderboard,
                                  .true_value = match_.state == TradingExchangePhase::finished
                                                    ? std::optional(match_.true_value)
                                                    : std::nullopt};
  for (const std::string& id : match_.participants) {
    const auto order = match_.orders.find(id);
    const bool sent = order != match_.orders.end();
    shown.orders.push_back({.player_id = id,
                            .player_name = players.get_player_name(id),
                            .bid = sent ? order->second.bid : std::nullopt,
                            .offer = sent ? order->second.offer : std::nullopt});
  }
  for (const Trade& trade : match_.trades) {
    shown.trades.push_back({.buyer_id = trade.buyer_id,
                            .buyer_name = trader_name(trade.buyer_id),
                            .seller_id = trade.seller_id,
                            .seller_name = trader_name(trade.seller_id),
                            .price = trade.price,
                            .timestamp = trade.timestamp});
  }
  for (const std::string& id : match_.winner_ids) {
    shown.winner_names.push_back(players.get_player_name(id));
  }
  return shown;
}

std::string TradingExchangeGame::trader_name(const std::string& id) const {
  return id == kExchangeId ? std::string(kExchangeName)
                           : context_.player_store().get_player_name(id);
}

}  // namespace lancade
