// The routes only the Game Master may use.
#pragma once

#include "http/router.hpp"
#include "server/context.hpp"

namespace lancade {

/**
 * @brief Adds the routes only the Game Master may use: starting rounds, choosing games,
 * ejecting players, ending the game, game settings and word reuse.
 * @param router The router.
 * @param ctx The server's context. It must outlive the router.
 */
void register_game_master_routes(http::Router& router, ServerContext& ctx);

}  // namespace lancade
