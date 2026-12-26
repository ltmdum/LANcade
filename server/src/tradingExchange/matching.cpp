#include "tradingExchange/matching.hpp"

#include <algorithm>
#include <cstddef>
#include <functional>
#include <optional>
#include <string>
#include <vector>

namespace lancade {
namespace {

/**
 * @brief Whether one order comes before another: the better price first, then the earlier.
 * @param a One order.
 * @param b The other.
 * @param better Whether a price is better than another: `std::greater` for bids, `std::less`
 * for offers.
 * @return True when `a` comes first.
 */
template <typename Better>
bool comes_before(const OrderEntry& a, const OrderEntry& b, Better better) {
  if (a.price != b.price) {
    return better(a.price, b.price);
  }
  return a.timestamp < b.timestamp;
}

/**
 * @brief The first resting order a new order trades with: the best one the new price reaches,
 * not the sender's own.
 * @param price The new order's price.
 * @param sender_id Who sent it.
 * @param resting The other side's resting orders.
 * @param better Whether a resting price is better than another, and so out of reach when it is
 * better than the new price: `std::less` for offers, `std::greater` for bids.
 * @return The resting order, or null when the new price reaches none.
 */
template <typename Better>
const OrderEntry* first_reached(double price, const std::string& sender_id,
                                const std::vector<OrderEntry>& resting, Better better) {
  const OrderEntry* first = nullptr;
  for (const OrderEntry& entry : resting) {
    if (entry.player_id != sender_id && !better(price, entry.price) &&
        (first == nullptr || comes_before(entry, *first, better))) {
      first = &entry;
    }
  }
  return first;
}

}  // namespace

std::vector<MatchResult> match_auction(std::vector<OrderEntry> bids,
                                       std::vector<OrderEntry> offers) {
  std::ranges::stable_sort(bids, [](const OrderEntry& a, const OrderEntry& b) {
    return comes_before(a, b, std::greater<>());
  });
  std::ranges::stable_sort(offers, [](const OrderEntry& a, const OrderEntry& b) {
    return comes_before(a, b, std::less<>());
  });
  std::vector<MatchResult> trades;
  for (std::size_t i = 0; i < bids.size() && i < offers.size(); ++i) {
    if (bids[i].price < offers[i].price) {
      break;
    }
    trades.push_back({.buyer_id = bids[i].player_id,
                      .seller_id = offers[i].player_id,
                      .price = (bids[i].price + offers[i].price) / 2});
  }
  return trades;
}

std::optional<MatchResult> match_bid_against_offers(double bid, const std::string& bidder_id,
                                                    const std::vector<OrderEntry>& offers) {
  const OrderEntry* offer = first_reached(bid, bidder_id, offers, std::less<>());
  if (offer == nullptr) {
    return std::nullopt;
  }
  return MatchResult{.buyer_id = bidder_id, .seller_id = offer->player_id, .price = offer->price};
}

std::optional<MatchResult> match_offer_against_bids(double offer, const std::string& offerer_id,
                                                    const std::vector<OrderEntry>& bids) {
  const OrderEntry* bid = first_reached(offer, offerer_id, bids, std::greater<>());
  if (bid == nullptr) {
    return std::nullopt;
  }
  return MatchResult{.buyer_id = bid->player_id, .seller_id = offerer_id, .price = bid->price};
}

}  // namespace lancade
