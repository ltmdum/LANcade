// The C++ copy of shared/src/cards.ts: a playing card from a standard 52-card deck.
#pragma once

#include <cstdint>
#include <nlohmann/json.hpp>

namespace lancade {

/// `Suit`: a suit of a standard deck.
enum class Suit : std::uint8_t { hearts, diamonds, clubs, spades };

/// `Rank`: a rank of a standard deck, written as `A`, `2` to `10`, `J`, `Q` and `K`.
enum class Rank : std::uint8_t {
  ace,
  two,
  three,
  four,
  five,
  six,
  seven,
  eight,
  nine,
  ten,
  jack,
  queen,
  king
};

/// `Card`: a playing card, with its suit, rank and value.
struct Card {
  Suit suit = Suit::hearts;
  Rank rank = Rank::ace;
  /// What it counts for: A is 1, 2 to 10 their number, J 11, Q 12 and K 13.
  int value = 0;
};

NLOHMANN_JSON_SERIALIZE_ENUM(Suit, {{Suit::hearts, "hearts"},
                                    {Suit::diamonds, "diamonds"},
                                    {Suit::clubs, "clubs"},
                                    {Suit::spades, "spades"}})

NLOHMANN_JSON_SERIALIZE_ENUM(Rank, {{Rank::ace, "A"},
                                    {Rank::two, "2"},
                                    {Rank::three, "3"},
                                    {Rank::four, "4"},
                                    {Rank::five, "5"},
                                    {Rank::six, "6"},
                                    {Rank::seven, "7"},
                                    {Rank::eight, "8"},
                                    {Rank::nine, "9"},
                                    {Rank::ten, "10"},
                                    {Rank::jack, "J"},
                                    {Rank::queen, "Q"},
                                    {Rank::king, "K"}})

/**
 * @brief Writes a card as JSON.
 * @param json Where.
 * @param card The card.
 */
void to_json(nlohmann::ordered_json& json, const Card& card);

}  // namespace lancade
