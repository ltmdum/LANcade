#include "plugins/heartbeat-route.hpp"

#include <memory>
#include <utility>

#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"

namespace lancade {

void register_heartbeat_route(http::Router& router, HeartbeatRouteOptions options) {
  const auto shared = std::make_shared<HeartbeatRouteOptions>(std::move(options));
  router.post("/api/heartbeat", [shared](const http::Request& request) {
    if (auto refused = shared->reject_unless_player(request)) {
      return *refused;
    }
    if (shared->empty_session_reset != nullptr) {
      shared->empty_session_reset->heartbeat();
    }
    auto player_id = request.query("playerId");
    if (player_id && player_id->empty()) {
      player_id.reset();
    }
    if (player_id) {
      shared->presence->heartbeat(*player_id);
    }
    const auto page = request.query("page");
    if (shared->is_game_master(request) && page && !page->empty() &&
        shared->game_master_role->heartbeat(*page, player_id)) {
      shared->on_game_master_change();
    }
    return http::Response::empty(204);
  });
}

}  // namespace lancade
