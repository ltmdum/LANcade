// The routes players act through during a game.
#pragma once

#include <functional>
#include <optional>

#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "plugins/types.hpp"
#include "shared/stores/player-store.hpp"

namespace lancade {

/// What the round routes reach.
struct RoundRouteOptions {
  /// The current game.
  std::function<Game&()> get_game;
  /// Everyone who may act in the game. It must outlive the router.
  const PlayerStore* player_store = nullptr;
  /// Refuses a request unless it carries a valid key: the refusal, or nullopt to go on.
  std::function<std::optional<http::Response>(const http::Request&)> reject_unless_player;
  /// Whether a request carries the Game Master key. The Game Master may act without being a
  /// player, e.g. to skip a letter or show a round's results.
  std::function<bool(const http::Request&)> is_game_master;
};

/**
 * @brief Adds the routes players act through during a game: submitting words, finishing a timed
 * round, voting and the game's own actions. Only current players and the Game Master may act;
 * anyone else, such as an ejected player, is refused.
 * @param router The router.
 * @param options The current game, the players and the key checks.
 */
void register_round_routes(http::Router& router, RoundRouteOptions options);

}  // namespace lancade
