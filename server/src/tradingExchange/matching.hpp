// Trading Exchange's order matching: the auction's (a call auction), and continuous trading's.
#pragma once

#include <cstdint>
#include <optional>
#include <string>
#include <vector>

namespace lancade {

/// `OrderEntry`: one side of a player's order, with its price and when it was sent.
struct OrderEntry {
  std::string player_id;
  double price = 0;
  /// When it was sent: milliseconds since the Unix epoch.
  std::int64_t timestamp = 0;
};

/// `MatchResult`: two orders matched into a trade.
struct MatchResult {
  std::string buyer_id;
  std::string seller_id;
  double price = 0;

  /// Two trades are equal when their buyer, seller and price are.
  friend bool operator==(const MatchResult&, const MatchResult&) = default;
};

/**
 * @brief The auction's matching (`matchAuction`): pairs the highest bid with the lowest offer,
 * earliest first among equal prices, until they no longer cross. Each pair trades at the
 * midpoint of its prices.
 * @param bids Every bid.
 * @param offers Every offer.
 * @return The trades, in the order paired.
 */
[[nodiscard]] std::vector<MatchResult> match_auction(std::vector<OrderEntry> bids,
                                                     std::vector<OrderEntry> offers);

/**
 * @brief A new bid against the resting offers (`matchBidAgainstOffers`): it trades with the
 * lowest offer at or below it, the earliest of equal ones, at that offer's price.
 * @param bid The bid's price.
 * @param bidder_id Who bid; their own offer is never matched.
 * @param offers The resting offers.
 * @return The trade, or nullopt when no offer is low enough.
 */
[[nodiscard]] std::optional<MatchResult> match_bid_against_offers(
    double bid, const std::string& bidder_id, const std::vector<OrderEntry>& offers);

/**
 * @brief A new offer against the resting bids (`matchOfferAgainstBids`): it trades with the
 * highest bid at or above it, the earliest of equal ones, at that bid's price.
 * @param offer The offer's price.
 * @param offerer_id Who offered; their own bid is never matched.
 * @param bids The resting bids.
 * @return The trade, or nullopt when no bid is high enough.
 */
[[nodiscard]] std::optional<MatchResult> match_offer_against_bids(
    double offer, const std::string& offerer_id, const std::vector<OrderEntry>& bids);

}  // namespace lancade
