// Trading Exchange's order matching: the auction's, and a new order against the resting ones.
#include "tradingExchange/matching.hpp"

#include <catch2/catch_test_macros.hpp>
#include <vector>

namespace lancade {
namespace {

TEST_CASE("match_auction pairs the highest bids with the lowest offers at their midpoint") {
  const std::vector<OrderEntry> bids{{"B", 16, 2}, {"C", 12, 3}, {"A", 20, 1}};
  const std::vector<OrderEntry> offers{{"F", 25, 3}, {"D", 8, 1}, {"E", 15, 2}};

  // C's bid of 12 is below F's offer of 25, so the third pair doesn't trade.
  CHECK(match_auction(bids, offers) == std::vector<MatchResult>{{"A", "D", 14}, {"B", "E", 15.5}});
}

TEST_CASE("match_auction trades nothing without a bid at or above an offer") {
  CHECK(match_auction({{"A", 5, 1}}, {{"B", 10, 1}}).empty());
  CHECK(match_auction({}, {}).empty());
  CHECK(match_auction({{"A", 10, 1}}, {}).empty());
  CHECK(match_auction({}, {{"A", 10, 1}}).empty());
}

TEST_CASE("match_auction pairs equal prices earliest first") {
  const std::vector<OrderEntry> bids{{"A", 20, 100}, {"B", 20, 50}};
  const std::vector<OrderEntry> offers{{"C", 10, 200}, {"D", 10, 100}};

  CHECK(match_auction(bids, offers) == std::vector<MatchResult>{{"B", "D", 15}, {"A", "C", 15}});
}

TEST_CASE(
    "match_bid_against_offers trades at the lowest offer it reaches, the earliest of equals") {
  const std::vector<OrderEntry> offers{{"X", 18, 1}, {"Y", 12, 3}, {"Z", 15, 2}, {"W", 12, 2}};

  CHECK(match_bid_against_offers(16, "A", offers) == MatchResult{"A", "W", 12});
}

TEST_CASE("match_bid_against_offers finds no trade below every offer, nor with the bidder's own") {
  CHECK_FALSE(match_bid_against_offers(15, "A", {{"X", 20, 1}}));
  CHECK_FALSE(match_bid_against_offers(15, "A", {{"A", 10, 1}}));
}

TEST_CASE("match_offer_against_bids trades at the highest bid it reaches, the earliest of equals") {
  const std::vector<OrderEntry> bids{{"X", 10, 1}, {"Y", 20, 3}, {"Z", 15, 2}, {"W", 20, 2}};

  CHECK(match_offer_against_bids(18, "A", bids) == MatchResult{"W", "A", 20});
}

TEST_CASE("match_offer_against_bids finds no trade above every bid, nor with the offerer's own") {
  CHECK_FALSE(match_offer_against_bids(10, "A", {{"X", 5, 1}}));
  CHECK_FALSE(match_offer_against_bids(15, "A", {{"A", 20, 1}}));
}

}  // namespace
}  // namespace lancade
