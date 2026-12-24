// The state every page is sent.
#pragma once

#include <nlohmann/json.hpp>

#include "server/context.hpp"

namespace lancade {

/**
 * @brief The state every page is sent (`ServerState`): the current game's own state, plus the
 * games, medals, countdown, lifecycle stage, presence, take-over and session keys.
 * @param ctx The server's context.
 * @return It.
 */
[[nodiscard]] nlohmann::ordered_json build_public_state(ServerContext& ctx);

/**
 * @brief Whether the game is at a point only the Game Master can move on from: outside a round,
 * or during one someone is holding up.
 * @param ctx The server's context.
 * @return True when it needs the Game Master now.
 */
[[nodiscard]] bool game_needs_game_master(ServerContext& ctx);

/**
 * @brief Brings the inactive and offline players up to date.
 * @param ctx The server's context.
 * @return True when anyone became, or stopped being, inactive or offline.
 */
bool track_presence(ServerContext& ctx);

}  // namespace lancade
