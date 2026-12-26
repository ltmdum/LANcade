// Trading Exchange, where no API-suite case reaches: orders sent again, a deal too big, and the
// podium before the end.
#include "tradingExchange/tradingexchange.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <nlohmann/json.hpp>
#include <string>

#include "plugins/fake-game.hpp"
#include "shared/stores/player-store.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;
using testing::FakeGameContext;

/**
 * @brief A player's orders, as an action.
 * @param bid The bid.
 * @param offer The offer.
 * @return The action.
 */
nlohmann::ordered_json orders(int bid, int offer) {
  return {{"type", "submit_orders"}, {"bid", bid}, {"offer", offer}};
}

TEST_CASE("Trading Exchange sends a traded order again, at the last price of each traded side") {
  FakeGameContext fake;
  TradingExchangeGame game(fake.context());
  const std::string ada = game.join_player({.name = "Ada"}).player_id;
  const std::string bo = game.join_player({.name = "Bo"}).player_id;
  const std::string cy = game.join_player({.name = "Cy"}).player_id;
  game.update_settings({{"autoSubmitMs", 1000}});
  game.start_round(5s);
  game.handle_action(ada, orders(25, 30));
  game.handle_action(bo, orders(5, 10));
  // Ada buys from Bo at 17.5, emptying Ada's bid and Bo's offer; Cy's orders rest.
  game.handle_action(cy, orders(1, 16));
  CHECK(game.get_state()["exchange"]["autoSubmitEndsAt"] ==
        nlohmann::ordered_json{{ada, kClockStart + 1000}, {bo, kClockStart + 1000}});

  fake.clock().advance(1000ms);

  // Ada bids 17 again, buying from Cy at 16; Bo offers 18 again.
  const nlohmann::ordered_json exchange = game.get_state()["exchange"];
  CHECK(exchange["trades"][1]["sellerId"] == cy);
  CHECK(exchange["trades"][1]["price"] == 16);
  CHECK(exchange["orders"][1]["offer"] == 18);
  CHECK(exchange["autoSubmitEndsAt"] ==
        nlohmann::ordered_json{{ada, kClockStart + 2000}, {cy, kClockStart + 2000}});
}

TEST_CASE("Trading Exchange stays in the lobby when the deck can't deal everyone their cards") {
  FakeGameContext fake;
  std::string player;
  for (const auto* name : {"Ada", "Bo", "Cy", "Di", "Ed"}) {
    player = fake.player_store().join_player({.name = name}).player_id;
  }
  TradingExchangeGame game(fake.context());
  game.update_settings({{"cardsPerPlayer", 11}});

  CHECK_FALSE(game.start_round(5s).ok);

  CHECK(game.get_state()["exchange"]["state"] == "idle");
  const auto reply = game.handle_action(player, orders(1, 2));
  CHECK((reply && reply->reason == "not_trading"));
}

TEST_CASE("Trading Exchange has no podium before it finishes") {
  FakeGameContext fake;
  const TradingExchangeGame game(fake.context());

  CHECK_FALSE(game.get_olympics_result().has_value());
}

}  // namespace
}  // namespace lancade
