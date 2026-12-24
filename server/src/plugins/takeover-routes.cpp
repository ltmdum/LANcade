#include "plugins/takeover-routes.hpp"

#include <memory>
#include <optional>
#include <string>
#include <utility>

#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "plugins/game-master-role.hpp"
#include "shared/api.hpp"
#include "shared/utils/json-object.hpp"

namespace lancade {
namespace {

/**
 * @brief `POST /api/takeover/request`: a current player asks to take over.
 * @param options What the routes reach.
 * @param request The request.
 * @return The claim token, or why not.
 */
http::Response ask(const TakeoverRouteOptions& options, const http::Request& request) {
  if (auto refused = options.reject_unless_player(request)) {
    return *refused;
  }
  const auto* player_id = json_field(request.body(), "playerId");
  if (player_id == nullptr || !player_id->is_string() ||
      !options.player_store->has_player(player_id->get_ref<const std::string&>())) {
    return http::Response::error(403, "not_a_player");
  }
  const auto& id = player_id->get_ref<const std::string&>();
  const TakeoverRequestOutcome outcome = options.game_master_role->request(
      {.id = id, .name = options.player_store->get_player_name(id)});
  if (!outcome.ok) {
    return http::Response::error(409, outcome.error);
  }
  options.on_change();
  return http::Response::json(200, {{"token", outcome.token}});
}

/**
 * @brief `POST /api/takeover/answer`: the Game Master accepts or declines the request.
 * @param options What the routes reach.
 * @param request The request.
 * @return `{ok: true}`, or 409 `no_request` when nobody has asked.
 */
http::Response answer(const TakeoverRouteOptions& options, const http::Request& request) {
  if (auto refused = options.reject_unless_game_master(request)) {
    return *refused;
  }
  const auto* accept = json_field(request.body(), "accept");
  if (!options.game_master_role->answer(accept != nullptr && accept->is_boolean() &&
                                        accept->get<bool>())) {
    return http::Response::error(409, "no_request");
  }
  options.on_change();
  return http::Response::json(200, GameReply{});
}

/**
 * @brief `POST /api/takeover/claim`: swaps a granted request's token for the Game Master key.
 * @param options What the routes reach.
 * @param request The request.
 * @return The new key, or 403 `not_granted`.
 */
http::Response claim(const TakeoverRouteOptions& options, const http::Request& request) {
  if (auto refused = options.reject_unless_player(request)) {
    return *refused;
  }
  const auto* token = json_field(request.body(), "token");
  const auto key = token != nullptr && token->is_string()
                       ? options.game_master_role->claim(token->get_ref<const std::string&>())
                       : std::nullopt;
  if (!key) {
    return http::Response::error(403, "not_granted");
  }
  return http::Response::json(200, {{"key", *key}});
}

}  // namespace

void register_takeover_routes(http::Router& router, TakeoverRouteOptions options) {
  const auto shared = std::make_shared<const TakeoverRouteOptions>(std::move(options));
  router.get("/api/takeover/check", [shared](const http::Request& request) {
    return shared->reject_unless_game_master(request).value_or(http::Response::empty(204));
  });
  router.post("/api/takeover/request",
              [shared](const http::Request& request) { return ask(*shared, request); });
  router.post("/api/takeover/answer",
              [shared](const http::Request& request) { return answer(*shared, request); });
  router.post("/api/takeover/claim",
              [shared](const http::Request& request) { return claim(*shared, request); });
}

}  // namespace lancade
