// Which requests may use which routes: the access keys, and the refusals.
#pragma once

#include <optional>
#include <string>
#include <string_view>

#include "http/request.hpp"
#include "http/response.hpp"
#include "server/context.hpp"
#include "shared/utils/access-key.hpp"

namespace lancade {

/**
 * @brief The access a request's key gives: the `key` query value, else the body's `key` when
 * it is text.
 * @param ctx The server's context.
 * @param request The request.
 * @return The access, or nullopt when the key is missing or unknown.
 */
[[nodiscard]] std::optional<AccessLevel> classify_request(const ServerContext& ctx,
                                                          const http::Request& request);

/**
 * @brief The page a request comes from, which each page names when it loads, so the Game
 * Master's own page can always reconnect.
 * @param request The request.
 * @return Its `page` query value, or empty.
 */
[[nodiscard]] std::string request_page(const http::Request& request);

/**
 * @brief Refuses a device that has failed the key check too often of late.
 * @param ctx The server's context.
 * @param request The request.
 * @return The 429 `too_many_attempts`, with the seconds left as `Retry-After`, or nullopt to go
 * on.
 */
[[nodiscard]] std::optional<http::Response> is_rate_limited(ServerContext& ctx,
                                                            const http::Request& request);

/**
 * @brief Counts a failed key check against the device, for the rate limit, and logs a warning
 * when it blocks the device.
 * @param ctx The server's context.
 * @param request The request.
 */
void record_auth_failure(ServerContext& ctx, const http::Request& request);

/**
 * @brief Where to send someone using a Game Master link that was retired when another player
 * took over as Game Master.
 * @param ctx The server's context.
 * @return The player link, saying who the Game Master is now.
 */
[[nodiscard]] std::string player_url_after_handover(const ServerContext& ctx);

/**
 * @brief Points a request that uses a Game Master key retired by a take-over or a reset at the
 * player link, rather than counting it as a failed key.
 * @param ctx The server's context.
 * @param request The request.
 * @return The 410, or nullopt to go on.
 */
[[nodiscard]] std::optional<http::Response> reject_if_handed_over(const ServerContext& ctx,
                                                                  const http::Request& request);

/**
 * @brief Keeps a second Game Master page out while another holds the Game Master's live
 * connection.
 * @param ctx The server's context.
 * @param request The request.
 * @param message What the refusal says.
 * @return The 409 `game_master_already_connected`, or nullopt to go on.
 */
[[nodiscard]] std::optional<http::Response> reject_if_game_master_connected(
    const ServerContext& ctx, const http::Request& request, std::string_view message);

/**
 * @brief Refuses a request whose key is missing, or doesn't give the access a route needs,
 * counting it against the device.
 * @param ctx The server's context.
 * @param request The request.
 * @param required The access needed: `player` lets the Game Master in too.
 * @return The refusal (401 `unauthorized`, or the rate limit's or a take-over's), or nullopt to
 * go on.
 */
[[nodiscard]] std::optional<http::Response> reject_if_unauthorized(ServerContext& ctx,
                                                                   const http::Request& request,
                                                                   AccessLevel required);

}  // namespace lancade
