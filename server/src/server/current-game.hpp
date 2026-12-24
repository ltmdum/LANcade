// Which game is being played, and switching to another.
#pragma once

#include <string_view>

#include "server/context.hpp"

namespace lancade {

/**
 * @brief Cancels a pending pre-round countdown, without broadcasting.
 * @param ctx The server's context.
 */
void cancel_pending_start(ServerContext& ctx);

/**
 * @brief Makes a game the current one: a fresh instance, replacing the current game.
 * @param ctx The server's context.
 * @param game_id The game's id.
 * @return False, changing nothing, when no enabled game has the id.
 */
bool ensure_game(ServerContext& ctx, std::string_view game_id);

}  // namespace lancade
