// Trading Exchange: everyone is dealt cards, most of them hidden, and players buy and sell
// contracts on what all the cards add up to. A game is one round: an auction, then trading
// rounds that reveal a card each, then every contract settles at the cards' total.
#pragma once

#include <chrono>
#include <cstdint>
#include <map>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/cards/deck.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"
#include "shared/utils/clock.hpp"
#include "tradingExchange/matching.hpp"

namespace lancade {

/// `TradingExchangeMatchState['state']`: where the game is.
enum class TradingExchangePhase : std::uint8_t { idle, auction, trading, finished };

/// `TradingExchangeOrder`: a player's order as everyone sees it; a side is null once it trades.
struct TradingExchangeOrder {
  std::string player_id;
  std::string player_name;
  std::optional<double> bid = std::nullopt;
  std::optional<double> offer = std::nullopt;
};

/// `TradingExchangeTrade`: a trade, naming each side. Settlement trades name the exchange.
struct TradingExchangeTrade {
  std::string buyer_id;
  std::string buyer_name;
  std::string seller_id;
  std::string seller_name;
  double price = 0;
  /// When it traded: milliseconds since the Unix epoch.
  std::int64_t timestamp = 0;
};

/// `TradingExchangeLeaderboardEntry`: a player's profit or loss once the game is over.
struct TradingExchangeLeaderboardEntry {
  std::string player_id;
  std::string player_name;
  double pnl = 0;
};

/// `TradingExchangeMatchState`: the game, as everyone sees it.
struct TradingExchangeMatchState {
  int id = 0;
  TradingExchangePhase state = TradingExchangePhase::idle;
  int cards_per_player = 0;
  std::int64_t inactivity_timeout_ms = 0;
  int auto_submit_ms = 0;
  Hands player_cards;
  int revealed_card_count = 0;
  int current_round = 0;
  int total_rounds = 0;
  std::vector<TradingExchangeOrder> orders;
  std::vector<TradingExchangeTrade> trades;
  std::optional<std::int64_t> round_ends_at = std::nullopt;
  /// When each player whose order traded has it sent again, by ID.
  nlohmann::ordered_map<std::string, std::int64_t> auto_submit_ends_at;
  std::vector<std::string> participants;
  std::vector<std::string> auction_submitted_ids;
  std::vector<std::string> winner_ids;
  std::vector<std::string> winner_names;
  std::optional<std::vector<TradingExchangeLeaderboardEntry>> leaderboard = std::nullopt;
  /// The cards' total, shown once the game is over.
  std::optional<int> true_value = std::nullopt;
};

/// @copydoc to_json(nlohmann::ordered_json&, const TradingExchangeMatchState&)
void to_json(nlohmann::ordered_json& json, const TradingExchangeOrder& order);

/// @copydoc to_json(nlohmann::ordered_json&, const TradingExchangeMatchState&)
void to_json(nlohmann::ordered_json& json, const TradingExchangeTrade& trade);

/// @copydoc to_json(nlohmann::ordered_json&, const TradingExchangeMatchState&)
void to_json(nlohmann::ordered_json& json, const TradingExchangeLeaderboardEntry& entry);

/**
 * @brief Writes it as JSON, in the order Node sends it.
 * @param json Where.
 * @param state It.
 */
void to_json(nlohmann::ordered_json& json, const TradingExchangeMatchState& state);

/// Trading Exchange. Starting deals each player the same number of cards and opens the auction;
/// once every player has sent a bid and an offer, crossed orders trade at their midpoint and the
/// first trading round opens. Each trading round ends once the market has gone quiet for the
/// round's length, revealing another card in every hand; after the last, every open position
/// settles at the cards' total, and the most profit wins.
class TradingExchangeGame final : public Game {
 public:
  /**
   * @brief A game in the lobby.
   * @param context What it reaches.
   */
  explicit TradingExchangeGame(GameContext context);

  /// @copydoc Game::get_state
  [[nodiscard]] nlohmann::ordered_json get_state() const override;

  /// @copydoc Game::get_lifecycle_stage
  [[nodiscard]] LifecycleStage get_lifecycle_stage() const override;

  /// @copydoc Game::join_player
  JoinPlayerResult join_player(const JoinPlayerPayload& payload) override;

  /// @copydoc Game::get_waiting_on
  /// In the auction, the players who haven't sent their orders; trading has its own timer.
  [[nodiscard]] std::vector<std::string> get_waiting_on() const override;

  /// @copydoc Game::remove_player
  /// Their cards still count towards the cards' total, so it doesn't change mid-game; the
  /// auction ends without them once everyone else has sent orders. Never ends the round.
  bool remove_player(const std::string& player_id) override;

  /// @copydoc Game::start_round
  /// Deals the cards and opens the auction; each trading round lasts `duration` without a
  /// trade. The host starts it only with the 2 players it needs.
  StartRoundResult start_round(std::chrono::milliseconds duration) override;

  /// @copydoc Game::handle_action
  /// `{"type":"submit_orders","bid":…,"offer":…}` sends or replaces the player's orders: in the
  /// auction, or to trade with the resting orders.
  std::optional<GameReply> handle_action(const std::string& player_id,
                                         const nlohmann::ordered_json& action) override;

  /// @copydoc Game::update_settings
  /// `cardsPerPlayer` (1 to 13) and `autoSubmitMs` (0, none, to 60000), outside a game.
  std::optional<GameReply> update_settings(const nlohmann::ordered_json& settings) override;

  /// @copydoc Game::end_game
  /// Back to the lobby, with no game played.
  std::optional<GameReply> end_game() override;

  /// @copydoc Game::get_olympics_result
  /// Ranks the players by profit once the game is over.
  [[nodiscard]] std::optional<OlympicsResult> get_olympics_result() const override;

 private:
  /// A bid and an offer, as a player sends them.
  struct Quote {
    double bid = 0;
    double offer = 0;
  };

  /// One side of a player's order as the game holds it.
  struct Side {
    /// Its price; nullopt once it trades.
    std::optional<double> price = std::nullopt;
    /// When it was sent: milliseconds since the Unix epoch.
    std::int64_t sent_at = 0;
  };

  /// A player's order as the game holds it.
  struct Order {
    Side bid;
    Side offer;
  };

  /// A trade as the game holds it, without names.
  struct Trade {
    std::string buyer_id;
    std::string seller_id;
    double price = 0;
    std::int64_t timestamp = 0;
  };

  /// The game being played, or the empty one in the lobby.
  struct Match {
    int id = 0;
    TradingExchangePhase state = TradingExchangePhase::idle;
    int cards_per_player = 2;
    std::chrono::milliseconds inactivity_timeout{30000};
    int auto_submit_ms = 0;
    Hands player_cards;
    int revealed_card_count = 0;
    int current_round = 0;
    int total_rounds = 0;
    /// Each player's order, in the order they first sent one.
    nlohmann::ordered_map<std::string, Order> orders;
    std::vector<Trade> trades;
    std::optional<std::int64_t> round_ends_at = std::nullopt;
    nlohmann::ordered_map<std::string, std::int64_t> auto_submit_ends_at;
    std::vector<std::string> participants;
    /// Who has sent auction orders, in the order they first did.
    std::vector<std::string> auction_submitted_ids;
    std::vector<std::string> winner_ids;
    std::optional<std::vector<TradingExchangeLeaderboardEntry>> leaderboard = std::nullopt;
    int true_value = 0;
  };

  /**
   * @brief Takes a player's auction orders, and ends the auction once everyone has sent theirs.
   * Called only in the auction.
   * @param player_id The player.
   * @param quote Their bid and offer.
   * @return Done, or `not_participant`.
   */
  GameReply submit_auction_orders(const std::string& player_id, const Quote& quote);

  /**
   * @brief Takes a player's orders during trading, and trades each side with the best resting
   * order it reaches.
   * @param player_id The player.
   * @param quote Their bid and offer.
   * @return Done, or `not_trading` or `not_participant`.
   */
  GameReply submit_trading_orders(const std::string& player_id, const Quote& quote);

  /**
   * @brief Sets a player's order, sent now, in place of any they had.
   * @param player_id The player.
   * @param quote Their bid and offer.
   */
  void place_order(const std::string& player_id, const Quote& quote);

  /// Ends the auction: crossed orders trade, and the first trading round opens.
  void end_auction();

  /**
   * @brief Records a trade, emptying the traded side of each player's order: only open orders
   * trade, so both players have one.
   * @param trade The trade.
   */
  void record_trade(const MatchResult& trade);

  /**
   * @brief One side of every order still open, earliest sent first.
   * @param side Which: `&Order::bid` or `&Order::offer`.
   * @return Them, for matching.
   */
  [[nodiscard]] std::vector<OrderEntry> open_orders(Side Order::*side) const;

  /// Opens the next trading round, revealing another card after the first.
  void start_trading_round();

  /// Restarts the wait for the market to go quiet.
  void reset_inactivity_timer();

  /// The market has gone quiet: opens the next round, or ends the game after the last. Its
  /// timer runs only during trading.
  void handle_round_timeout();

  /// Ends the game: settles every open position at the cards' total and ranks the players.
  void finish_game();

  /**
   * @brief Each player's position from the trades: contracts bought less contracts sold.
   * @return It, by player.
   */
  [[nodiscard]] nlohmann::ordered_map<std::string, int> net_positions() const;

  /**
   * @brief Each player's profit or loss from the trades, most profit first.
   * @return The leaderboard.
   */
  [[nodiscard]] std::vector<TradingExchangeLeaderboardEntry> calculate_leaderboard() const;

  /**
   * @brief Starts the wait before a player whose order traded has it sent again, when the game
   * sends orders again (`autoSubmitMs` above 0) and trading is open.
   * @param player_id The player.
   */
  void start_auto_submit_timer(const std::string& player_id);

  /**
   * @brief Stops the wait before a player's order is sent again.
   * @param player_id The player.
   */
  void clear_auto_submit_timer(const std::string& player_id);

  /// Stops every wait for the game to send orders again, and the market's wait.
  void clear_timers();

  /**
   * @brief Sends a player's order again, each traded side at their last price on that side. Its
   * timer runs only during trading, for a player with an order that has traded. The bid stays
   * below the offer: a purchase is never above the bid it fills, nor a sale below the offer.
   * @param player_id The player.
   */
  void handle_auto_submit(const std::string& player_id);

  /**
   * @brief A player's last trade on one side. They have traded on that side, since only a trade
   * empties a side of an order.
   * @param player_id The player.
   * @param role Which side they were on: `&Trade::buyer_id` or `&Trade::seller_id`.
   * @return The trade.
   */
  [[nodiscard]] const Trade& last_trade(const std::string& player_id,
                                        std::string Trade::*role) const;

  /**
   * @brief The game as everyone sees it.
   * @return It.
   */
  [[nodiscard]] TradingExchangeMatchState match_state() const;

  /**
   * @brief A trade's side, named.
   * @param id The player's ID, or the exchange's.
   * @return Their name, or `Exchange`.
   */
  [[nodiscard]] std::string trader_name(const std::string& id) const;

  GameContext context_;
  Match match_;
  /// The number of cards the next game deals each player.
  int cards_per_player_ = 2;
  /// How long the next game waits before sending again an order that traded; 0 never does.
  int auto_submit_ms_ = 0;
  /// The wait for the market to go quiet.
  Timer inactivity_timer_;
  /// The waits before players' orders are sent again, by player.
  std::map<std::string, Timer> auto_submit_timers_;
};

}  // namespace lancade
