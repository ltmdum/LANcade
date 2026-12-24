#include "server/game-master-routes.hpp"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "http/text.hpp"
#include "plugins/countdown.hpp"
#include "plugins/lifecycle.hpp"
#include "plugins/types.hpp"
#include "plugins/waiting-players.hpp"
#include "server/access.hpp"
#include "server/context.hpp"
#include "server/current-game.hpp"
#include "server/event-stream.hpp"
#include "shared/api.hpp"
#include "shared/countdown.hpp"
#include "shared/routes/word-reuse.hpp"
#include "shared/utils/access-key.hpp"
#include "shared/utils/json-object.hpp"

namespace lancade {
namespace {

/// A Game Master route's handler, given the server's context and game once the key is checked.
using GameHandler = http::Response (*)(ServerContext&, Game&, const http::Request&);

/**
 * @brief Reads the digits text starts with, as JavaScript's `parseInt(text, 10)` does: after
 * any whitespace and a sign.
 * @param text The text.
 * @return The number, or NaN when no digit comes first.
 */
double parse_int(std::string_view text) {
  text = http::trim(text, http::kWhitespace);
  const bool negative = text.starts_with('-');
  if (negative || text.starts_with('+')) {
    text.remove_prefix(1);
  }
  double value = std::numeric_limits<double>::quiet_NaN();
  for (const char digit : text) {
    if (digit < '0' || digit > '9') {
      break;
    }
    value = (std::isnan(value) ? 0 : value * 10) + (digit - '0');
  }
  return negative ? -value : value;
}

/**
 * @brief A round's length as Node reads `durationMs` with `parseInt`: a number's whole part, or
 * the digits text starts with.
 * @param value The value sent, or null when missing.
 * @return The length, or nullopt unless it is above zero.
 */
std::optional<std::chrono::milliseconds> duration_of(const nlohmann::ordered_json* value) {
  double duration = std::numeric_limits<double>::quiet_NaN();
  if (value != nullptr && value->is_number()) {
    duration = std::trunc(value->get<double>());
  } else if (value != nullptr && value->is_string()) {
    duration = parse_int(value->get_ref<const std::string&>());
  }
  if (!(duration > 0)) {
    return std::nullopt;
  }
  return std::chrono::milliseconds(
      static_cast<std::int64_t>(std::min(duration, static_cast<double>(kMaxSafeInteger))));
}

/**
 * @brief The fewest players the current game needs.
 * @param ctx The server's context.
 * @return Its definition's minimum, or 1.
 */
std::size_t min_players(ServerContext& ctx) {
  const GameDefinition* definition = ctx.registry().get_game(ctx.current_game().selected_id);
  return definition != nullptr ? definition->min_players : 1;
}

/**
 * @brief Starts the round once the pre-round countdown ends, unless too few players are left.
 * @param ctx The server's context.
 * @param duration The round's length.
 * @param wait The countdown and its tail.
 */
void start_after_countdown(ServerContext& ctx, std::chrono::milliseconds duration,
                           std::chrono::milliseconds wait) {
  CurrentGame& current = ctx.current_game();
  const std::int64_t now = ctx.clock().now();
  current.pending_start = StartPending{.started_at = now, .starts_at = now + wait.count()};
  current.pending_start_timer = ctx.clock().set_timeout(
      [&ctx, duration] {
        CurrentGame& due = ctx.current_game();
        due.pending_start_timer = Timer();
        due.pending_start.reset();
        // Someone may have been ejected during the countdown.
        if (has_enough_players(ctx.player_store().get_player_ids().size(), min_players(ctx))) {
          ctx.game().start_round(duration);
        } else {
          broadcast_state(ctx);
        }
      },
      wait);
}

/**
 * @brief `POST /api/game-master/start`: starts a round, after the game's pre-round countdown if
 * it has one.
 * @param ctx The server's context.
 * @param game The current game.
 * @param request The request.
 * @return The response.
 */
http::Response start_round(ServerContext& ctx, Game& game, const http::Request& request) {
  const auto duration = duration_of(json_field(request.body(), "durationMs"));
  if (!duration) {
    return http::Response::error(400, "invalid_duration");
  }
  if (!has_enough_players(ctx.player_store().get_player_ids().size(), min_players(ctx))) {
    return http::Response::error(409, "not_enough_players");
  }
  const GameDefinition* definition = ctx.registry().get_game(ctx.current_game().selected_id);
  cancel_pending_start(ctx);
  if (definition != nullptr && definition->start_countdown.count() > 0) {
    start_after_countdown(ctx, *duration, definition->start_countdown + kStartCountdownTail);
  } else {
    game.start_round(*duration);
  }
  broadcast_state(ctx);
  return http::Response::json(200, GameReply{});
}

/**
 * @brief `POST /api/game-master/game`: switches to another game, outside a round.
 * @param ctx The server's context.
 * @param game The current game.
 * @param request The request.
 * @return The response.
 */
http::Response choose_game(ServerContext& ctx, Game& game, const http::Request& request) {
  const auto* id = json_field(request.body(), "gameId");
  const std::string game_id = id != nullptr && id->is_string() ? id->get<std::string>() : "";
  if (!ctx.registry().is_enabled(game_id)) {
    return http::Response::error(400, "unknown_game");
  }
  if (!can_switch_games(game)) {
    return http::Response::error(409, "round_active");
  }
  cancel_pending_start(ctx);
  ensure_game(ctx, game_id);
  broadcast_state(ctx);
  return http::Response::json(200, {{"ok", true}, {"selectedGameId", game_id}});
}

/**
 * @brief `POST /api/game-master/eject`: takes a player out of the session.
 * @param ctx The server's context.
 * @param game The current game.
 * @param request The request.
 * @return The response.
 */
http::Response eject_player(ServerContext& ctx, Game& game, const http::Request& request) {
  const auto* player_id = json_field(request.body(), "playerId");
  if (player_id == nullptr || !player_id->is_string() ||
      player_id->get_ref<const std::string&>().empty()) {
    return http::Response::error(400, "invalid_player");
  }
  const EjectOutcome outcome =
      ctx.waiting_players().eject(game, player_id->get<std::string>(), min_players(ctx));
  if (!outcome.ok) {
    return http::Response::error(outcome.error == "player_not_found" ? 404 : 409, outcome.error);
  }
  return http::Response::json(200, GameReply{});
}

/**
 * @brief A game's answer to an optional method, as the Game Master routes send it.
 * @param reply The answer, or nullopt when the game doesn't have the method.
 * @return 400 `not_supported`, the game's refusal, or `{ok: true}`.
 */
http::Response game_reply(const std::optional<GameReply>& reply) {
  if (!reply) {
    return http::Response::error(400, "not_supported");
  }
  return http::Response::json(reply->ok ? 200 : 400, *reply);
}

/**
 * @brief `POST /api/game-master/end`: ends the game early.
 * @param game The current game.
 * @return The response.
 */
http::Response end_game(ServerContext& /*ctx*/, Game& game, const http::Request& /*request*/) {
  return game_reply(game.end_game());
}

/**
 * @brief `POST /api/game-master/settings`: changes the game's own settings. A request without a
 * settings object is refused before the game is asked.
 * @param game The current game.
 * @param request The request.
 * @return The response.
 */
http::Response update_settings(ServerContext& /*ctx*/, Game& game, const http::Request& request) {
  // JavaScript's `typeof settings === 'object'` takes arrays too.
  const auto* settings = json_field(request.body(), "settings");
  if (settings == nullptr || !(settings->is_object() || settings->is_array())) {
    return http::Response::error(400, "invalid_request");
  }
  return game_reply(game.update_settings(*settings));
}

}  // namespace

void register_game_master_routes(http::Router& router, ServerContext& ctx) {
  const std::vector<std::pair<std::string_view, GameHandler>> routes{
      {"/api/game-master/start", start_round},        {"/api/game-master/game", choose_game},
      {"/api/game-master/eject", eject_player},       {"/api/game-master/end", end_game},
      {"/api/game-master/settings", update_settings},
  };
  for (const auto& [path, handler] : routes) {
    router.post(path, [&ctx, handler](const http::Request& request) {
      if (auto refused = reject_if_unauthorized(ctx, request, AccessLevel::game_master)) {
        return *refused;
      }
      return handler(ctx, ctx.game(), request);
    });
  }
  register_word_reuse_routes(
      router, {.session = &ctx.session(),
               .reject_unless_game_master = [&ctx](const http::Request& request) {
                 return reject_if_unauthorized(ctx, request, AccessLevel::game_master);
               }});
}

}  // namespace lancade
