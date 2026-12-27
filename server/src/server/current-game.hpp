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
 * @brief Makes a game the current one: a fresh instance, replacing the current game. Node also
 * answers false for an id no enabled game has; every caller here passes an enabled game's.
 * @param ctx The server's context.
 * @param game_id An enabled game's id.
 */
void ensure_game(ServerContext& ctx, std::string_view game_id);

/**
 * @brief Finishes resetting the session, as if the server had just started: back to the
 * default game, with a new session id. The player link stays the same.
 * @param ctx The server's context.
 */
void reset_to_default_game(ServerContext& ctx);

}  // namespace lancade
