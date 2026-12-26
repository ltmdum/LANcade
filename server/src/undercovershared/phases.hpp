// The Undercover games' phases that both share: the reveal, who the round is waiting on, and a
// round ended by an ejection.
#pragma once

#include <functional>
#include <string>
#include <string_view>
#include <vector>

#include "shared/api.hpp"
#include "undercovershared/match.hpp"

namespace lancade {

/// `PLAYER_EJECTED`: why a round ended when a player was ejected during it.
inline constexpr std::string_view kPlayerEjected = "player_ejected";

/**
 * @brief `REVEAL`: a participant sees their role, once.
 * @param match The match, in the reveal.
 * @param player_id The participant.
 * @return Their role, or `already_revealed`.
 */
WordReply handle_reveal_action(UndercoverMatch& match, const std::string& player_id);

/**
 * @brief `READY`: a participant who has seen their role is ready for the clues, once.
 * @param match The match, in the reveal.
 * @param player_id The participant.
 * @param on_all_ready What to do once every participant is ready.
 * @return Done, or `must_reveal_first` or `already_acted`.
 */
WordReply handle_ready_action(UndercoverMatch& match, const std::string& player_id,
                              const std::function<void()>& on_all_ready);

/**
 * @brief Who an Undercover game can't move on without: the participants not yet ready in the
 * reveal, those still to give a clue, those still to vote, and the agent while they guess.
 * @param match The match.
 * @param waiting_on_clues Who still has to give a clue, which each game decides.
 * @return Their IDs; empty outside a round.
 */
[[nodiscard]] std::vector<std::string> get_undercover_waiting_on(
    const UndercoverMatch& match,
    const std::function<std::vector<std::string>()>& waiting_on_clues);

/**
 * @brief Ends a round early because a player was ejected: the match goes between rounds, and
 * the caller awards no points for it.
 * @param match The match.
 * @return True if a round was being played and has now ended.
 */
bool end_round_for_ejection(UndercoverMatch& match);

}  // namespace lancade
