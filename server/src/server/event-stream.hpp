// The event stream every page listens to, and sending it the state.
#pragma once

#include "http/router.hpp"
#include "server/context.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {

/**
 * @brief Sends the latest state to every open event stream, after recording any medals the
 * game has just won and bringing presence up to date, then admits any waiting players once the
 * round they waited for has ended.
 * @param ctx The server's context.
 */
void broadcast_state(ServerContext& ctx);

/**
 * @brief Resets an empty session, marks players inactive or offline, and offers and grants
 * take-overs, on time: every second, broadcasting only when something changed.
 * @param ctx The server's context. It must outlive the timer.
 * @return The sweep's timer, which stops it when destroyed.
 */
[[nodiscard]] Timer start_sweep(ServerContext& ctx);

/**
 * @brief Adds `GET /api/events`, the event stream every page listens to: the state now, and
 * after every change.
 * @param router The router.
 * @param ctx The server's context. It must outlive the router.
 */
void register_event_stream_route(http::Router& router, ServerContext& ctx);

/**
 * @brief Tells the Game Master's page, if its stream is open, that another player has taken
 * over, then closes the stream so the Game Master's slot is free.
 * @param ctx The server's context.
 */
void end_game_master_connection(ServerContext& ctx);

}  // namespace lancade
