#include "shared/cards/deck.hpp"

#include <array>
#include <cstddef>
#include <string>
#include <utility>
#include <vector>

#include "shared/cards.hpp"
#include "shared/utils/random.hpp"

namespace lancade {
namespace {

/// `SUITS`: every suit, in the order a deck is built.
constexpr std::array kSuits{Suit::hearts, Suit::diamonds, Suit::clubs, Suit::spades};

/// `RANKS`: every rank, from A to K.
constexpr std::array kRanks{Rank::ace,  Rank::two,   Rank::three, Rank::four, Rank::five,
                            Rank::six,  Rank::seven, Rank::eight, Rank::nine, Rank::ten,
                            Rank::jack, Rank::queen, Rank::king};

/// `RANK_VALUES`: each rank's value, in `kRanks`' order: A is 1, J 11, Q 12 and K 13.
constexpr std::array kRankValues{1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13};

static_assert(kRanks.size() == kRankValues.size());

}  // namespace

std::vector<Card> create_deck() {
  std::vector<Card> deck;
  deck.reserve(kSuits.size() * kRanks.size());
  for (const Suit suit : kSuits) {
    for (std::size_t i = 0; i < kRanks.size(); ++i) {
      deck.push_back({.suit = suit, .rank = kRanks.at(i), .value = kRankValues.at(i)});
    }
  }
  return deck;
}

void shuffle(std::vector<Card>& deck, Random& random) {
  for (std::size_t i = deck.size(); i > 1; --i) {
    const auto j = static_cast<std::size_t>(random.next() * static_cast<double>(i));
    std::swap(deck[i - 1], deck[j]);
  }
}

Hands deal_cards(std::vector<Card>& deck, const std::vector<std::string>& player_ids,
                 std::size_t cards_per_player) {
  Hands hands;
  for (const std::string& id : player_ids) {
    const auto end = deck.begin() + static_cast<std::ptrdiff_t>(cards_per_player);
    hands[id].assign(deck.begin(), end);
    deck.erase(deck.begin(), end);
  }
  return hands;
}

}  // namespace lancade
