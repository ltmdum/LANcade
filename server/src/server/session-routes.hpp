// The routes every page uses.
#pragma once

#include "http/router.hpp"
#include "server/context.hpp"

namespace lancade {

/**
 * @brief Adds the routes every page uses: the health check, the state, the games, the event
 * stream, joining, the catalogue, heartbeats, taking over as Game Master and acting in a round.
 * @param router The router.
 * @param ctx The server's context. It must outlive the router.
 */
void register_session_routes(http::Router& router, ServerContext& ctx);

}  // namespace lancade
