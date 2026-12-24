// The heartbeat every page sends to say its device is still there.
#pragma once

#include <functional>
#include <optional>

#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "plugins/empty-session-reset.hpp"
#include "plugins/game-master-role.hpp"
#include "plugins/presence.hpp"

namespace lancade {

/// What the heartbeat route records heartbeats in, and its key checks.
struct HeartbeatRouteOptions {
  /// Where players' heartbeats are recorded. It must outlive the router.
  Presence* presence = nullptr;
  /// Where Game Master pages' heartbeats, and who the Game Master plays as, are recorded. It must
  /// outlive the router.
  GameMasterRole* game_master_role = nullptr;
  /// Called when a heartbeat changes which player is the Game Master, so everyone hears.
  std::function<void()> on_game_master_change;
  /// Told about every heartbeat with a valid key, whether or not the device has joined, so the
  /// session resets only once every device has gone; null when sessions don't reset. It must
  /// outlive the router.
  EmptySessionReset* empty_session_reset = nullptr;
  /// Whether a request carries the Game Master key.
  std::function<bool(const http::Request&)> is_game_master;
  /// Refuses a request unless it carries a valid key: the refusal, or nullopt to go on.
  std::function<std::optional<http::Response>(const http::Request&)> reject_unless_player;
};

/**
 * @brief Adds `POST /api/heartbeat`, which every page sends every few seconds to say its device
 * is still there. It carries only the key, the page's id and, once the device has joined, its
 * player ID in the query string, and gets an empty 204 back, so it stays as light as possible.
 * @param router The router.
 * @param options Where heartbeats are recorded, and the key checks.
 */
void register_heartbeat_route(http::Router& router, HeartbeatRouteOptions options);

}  // namespace lancade
