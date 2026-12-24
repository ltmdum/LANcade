#include "plugins/round-routes.hpp"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <memory>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <utility>

#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/utils/input-validation.hpp"
#include "shared/utils/json-object.hpp"

namespace lancade {
namespace {

/// A round route's handler, given the game once the request may act in it.
using GameHandler = std::function<http::Response(Game&, const http::Request&)>;

/**
 * @brief The player a request acts for.
 * @param request The request.
 * @return The body's `playerId`, or empty when it isn't text.
 */
std::string player_of(const http::Request& request) {
  const auto* player_id = json_field(request.body(), "playerId");
  return player_id != nullptr && player_id->is_string() ? player_id->get<std::string>() : "";
}

/**
 * @brief A game's refusal or reply, as the routes send it: 400 when refused.
 * @param reply The reply.
 * @return The response.
 */
template <typename Reply>
http::Response reply_of(const Reply& reply) {
  return http::Response::json(reply.ok ? 200 : 400, reply);
}

/**
 * @brief `POST /api/round/submit`: a word, or a game's command word.
 * @param game The game.
 * @param request The request.
 * @return The response.
 */
http::Response submit_word(Game& game, const http::Request& request) {
  const auto* word = json_field(request.body(), "word");
  // A missing or null word is an empty one.
  const auto checked =
      validate_word(word != nullptr && !word->is_null() ? *word : nlohmann::ordered_json(""));
  if (!checked.ok) {
    return http::Response::error(400, checked.reason);
  }
  const auto* category = json_field(request.body(), "category");
  WordReply result = game.submit_word(player_of(request), checked.value,
                                      category != nullptr && category->is_string()
                                          ? std::optional(category->get<std::string>())
                                          : std::nullopt);
  result.accepted = result.ok;
  return reply_of(result);
}

/**
 * @brief `POST /api/round/finish`: a player has finished a timed round.
 * @param game The game.
 * @param request The request, whose `roundId` is read as JavaScript's `parseInt` reads it.
 * @return The response.
 */
http::Response finish_round(Game& game, const http::Request& request) {
  const double round_id = parse_int(json_field(request.body(), "roundId"));
  if (!std::isfinite(round_id)) {
    return http::Response::error(400, "invalid_round");
  }
  // Beyond the numbers JavaScript holds exactly, no round's ID matches.
  constexpr auto kLimit = static_cast<double>(kMaxSafeInteger + 1);
  const auto result = game.finish_round(
      player_of(request), static_cast<std::int64_t>(std::clamp(round_id, -kLimit, kLimit)));
  if (!result) {
    return http::Response::error(400, "not_supported");
  }
  return reply_of(*result);
}

/**
 * @brief `POST /api/round/votes`: a player's votes, from `downvotedWordIds`, `votes` or the
 * whole body.
 * @param game The game.
 * @param request The request.
 * @return The response.
 */
http::Response submit_votes(Game& game, const http::Request& request) {
  const nlohmann::ordered_json& body = request.body();
  const nlohmann::ordered_json* votes = json_field(body, "downvotedWordIds");
  if (votes == nullptr) {
    votes = json_field(body, "votes");
  }
  const GameReply result = game.submit_votes(player_of(request), votes != nullptr ? *votes : body);
  return reply_of(result);
}

/**
 * @brief `POST /api/round/action`: one of the game's own actions.
 * @param game The game.
 * @param request The request.
 * @return The response.
 */
http::Response handle_action(Game& game, const http::Request& request) {
  const auto* action = json_field(request.body(), "action");
  const auto result = game.handle_action(player_of(request),
                                         action != nullptr ? *action : nlohmann::ordered_json());
  if (!result) {
    return http::Response::error(400, "not_supported");
  }
  return reply_of(*result);
}

}  // namespace

void register_round_routes(http::Router& router, RoundRouteOptions options) {
  const auto shared = std::make_shared<RoundRouteOptions>(std::move(options));
  // Runs the key check, then finds the game and checks that the request comes from one of its
  // current players or the Game Master.
  const auto for_player = [shared](GameHandler handler) {
    return [shared, handler = std::move(handler)](const http::Request& request) {
      if (auto refused = shared->reject_unless_player(request)) {
        return *refused;
      }
      const std::string player_id = player_of(request);
      if (!shared->player_store->has_player(player_id) && !shared->is_game_master(request)) {
        return http::Response::error(403, "not_a_player");
      }
      return handler(shared->get_game(), request);
    };
  };
  router.post("/api/round/submit", for_player(submit_word));
  router.post("/api/round/finish", for_player(finish_round));
  router.post("/api/round/votes", for_player(submit_votes));
  router.post("/api/round/action", for_player(handle_action));
}

}  // namespace lancade
