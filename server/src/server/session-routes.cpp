#include "server/session-routes.hpp"

#include <nlohmann/json.hpp>
#include <optional>
#include <string>

#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "plugins/heartbeat-route.hpp"
#include "plugins/round-routes.hpp"
#include "plugins/takeover-routes.hpp"
#include "plugins/types.hpp"
#include "plugins/waiting-players.hpp"
#include "server/access.hpp"
#include "server/context.hpp"
#include "server/event-stream.hpp"
#include "server/public-state.hpp"
#include "shared/utils/access-key.hpp"
#include "shared/utils/input-validation.hpp"
#include "shared/utils/json-object.hpp"

namespace lancade {
namespace {

/**
 * @brief `POST /api/players/join`: joins the game, or joins again under a new name.
 * @param ctx The server's context.
 * @param request The request.
 * @return The player, or the refusal.
 */
http::Response join_player(ServerContext& ctx, const http::Request& request) {
  if (auto refused = reject_if_unauthorized(ctx, request, AccessLevel::player)) {
    return *refused;
  }
  const auto* name = json_field(request.body(), "name");
  const auto checked = validate_player_name(name != nullptr ? *name : nlohmann::ordered_json());
  if (!checked.ok) {
    return http::Response::error(400, checked.reason);
  }
  const auto* player_id = json_field(request.body(), "playerId");
  const GameDefinition* definition = ctx.registry().get_game(ctx.current_game().selected_id);
  const JoinOutcome result =
      ctx.waiting_players().join(ctx.game(),
                                 {.name = checked.value,
                                  .player_id = player_id != nullptr && player_id->is_string()
                                                   ? std::optional(player_id->get<std::string>())
                                                   : std::nullopt},
                                 definition != nullptr ? definition->max_players : std::nullopt);
  if (!result.ok) {
    return http::Response::error(result.error == "name_taken" ? 409 : 400, result.error);
  }
  return http::Response::json(
      200, {{"playerId", result.player_id}, {"name", result.name}, {"waiting", result.waiting}});
}

}  // namespace

void register_session_routes(http::Router& router, ServerContext& ctx) {
  const auto reject_unless_player = [&ctx](const http::Request& request) {
    return reject_if_unauthorized(ctx, request, AccessLevel::player);
  };
  const auto is_game_master = [&ctx](const http::Request& request) {
    return classify_request(ctx, request) == AccessLevel::game_master;
  };
  router.get("/health",
             [](const http::Request&) { return http::Response::json(200, {{"ok", true}}); });
  router.get("/api/state", [&ctx, reject_unless_player](const http::Request& request) {
    if (auto refused = reject_unless_player(request)) {
      return *refused;
    }
    if (auto refused = reject_if_game_master_connected(
            ctx, request, "Only one Game Master can connect at a time.")) {
      return *refused;
    }
    return http::Response::json(200, build_public_state(ctx));
  });
  router.get("/api/games", [&ctx, reject_unless_player](const http::Request& request) {
    if (auto refused = reject_unless_player(request)) {
      return *refused;
    }
    return http::Response::json(200, json_object({
                                         {"selectedGameId", ctx.current_game().selected_id},
                                         {"games", ctx.registry().list_enabled_games()},
                                     }));
  });
  register_event_stream_route(router, ctx);
  router.post("/api/players/join",
              [&ctx](const http::Request& request) { return join_player(ctx, request); });
  register_heartbeat_route(router, {.presence = &ctx.presence(),
                                    .game_master_role = &ctx.game_master_role(),
                                    .on_game_master_change = [&ctx] { broadcast_state(ctx); },
                                    .empty_session_reset = ctx.empty_session_reset(),
                                    .is_game_master = is_game_master,
                                    .reject_unless_player = reject_unless_player});
  register_takeover_routes(router, {.game_master_role = &ctx.game_master_role(),
                                    .player_store = &ctx.player_store(),
                                    .on_change = [&ctx] { broadcast_state(ctx); },
                                    .reject_unless_player = reject_unless_player,
                                    .reject_unless_game_master =
                                        [&ctx](const http::Request& request) {
                                          return reject_if_unauthorized(ctx, request,
                                                                        AccessLevel::game_master);
                                        }});
  register_round_routes(router, {.get_game = [&ctx]() -> Game& { return ctx.game(); },
                                 .player_store = &ctx.player_store(),
                                 .reject_unless_player = reject_unless_player,
                                 .is_game_master = is_game_master});
}

}  // namespace lancade
