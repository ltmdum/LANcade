// A standard 52-card deck: building it, shuffling it and dealing from it.
#pragma once

#include <cstddef>
#include <nlohmann/json.hpp>
#include <string>
#include <vector>

#include "shared/cards.hpp"
#include "shared/utils/random.hpp"

namespace lancade {

/// Each player's hand, by ID, in the order they were dealt.
using Hands = nlohmann::ordered_map<std::string, std::vector<Card>>;

/**
 * @brief A standard 52-card deck (`createDeck`): each suit in turn, its ranks from A to K.
 * @return The deck.
 */
[[nodiscard]] std::vector<Card> create_deck();

/**
 * @brief Shuffles a deck in place (`shuffle`), by Fisher-Yates from the last card down.
 * @param deck The deck.
 * @param random Where each pick comes from.
 */
void shuffle(std::vector<Card>& deck, Random& random);

/**
 * @brief Deals each player in turn the same number of cards from the top of a deck
 * (`dealCards`), taking them out of it.
 * @param deck The deck, holding enough cards for everyone.
 * @param player_ids The players, in the order they are dealt.
 * @param cards_per_player How many cards each gets.
 * @return Each player's hand.
 */
[[nodiscard]] Hands deal_cards(std::vector<Card>& deck, const std::vector<std::string>& player_ids,
                               std::size_t cards_per_player);

}  // namespace lancade
