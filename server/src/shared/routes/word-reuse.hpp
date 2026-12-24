// The Game Master's No repeat words setting.
#pragma once

#include <functional>
#include <optional>

#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "shared/stores/session-store.hpp"

namespace lancade {

/// What the word-reuse routes reach.
struct WordReuseRouteOptions {
  /// The session, which holds the setting. It must outlive the router.
  Session* session = nullptr;
  /// Refuses a request unless it carries the Game Master key: the refusal, or nullopt to go on.
  std::function<std::optional<http::Response>(const http::Request&)> reject_unless_game_master;
};

/**
 * @brief Adds the Game Master's routes for whether words from previous games may be used again:
 * `GET /api/game-master/word-reuse` says `{enabled}` (true until set), and `PUT` takes
 * `{enabled}`, a boolean, and refuses anything else.
 * @param router The router.
 * @param options The session and the key check.
 */
void register_word_reuse_routes(http::Router& router, WordReuseRouteOptions options);

}  // namespace lancade
