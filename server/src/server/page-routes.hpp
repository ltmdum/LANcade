// What browsers load: the guides, the built frontend and the invite links, then the answers for
// anything no route took.
#pragma once

#include "http/router.hpp"
#include "server/context.hpp"

namespace lancade {

/**
 * @brief Adds what browsers load: the guides on an offline host (unless `DOCS_DIR` is empty),
 * the built frontend's files (unless `STATIC_DIR` is empty), and its page at the landing pages
 * and the invite links. An invite link with a wrong key counts against the device, which is
 * refused once the rate limit blocks it. Add these after every API route.
 * @param router The router.
 * @param ctx The server's context. It must outlive the router.
 */
void register_page_routes(http::Router& router, ServerContext& ctx);

/**
 * @brief Sets the answer for anything no route took: a JSON 404 under `/api/`, otherwise a 404
 * that counts against the device as a bad URL, or the rate limit's 429.
 * @param router The router.
 * @param ctx The server's context. It must outlive the router.
 */
void register_fallbacks(http::Router& router, ServerContext& ctx);

}  // namespace lancade
