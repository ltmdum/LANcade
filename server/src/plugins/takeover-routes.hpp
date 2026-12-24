// The routes for taking over as Game Master.
#pragma once

#include <functional>
#include <optional>

#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "plugins/game-master-role.hpp"
#include "shared/stores/player-store.hpp"

namespace lancade {

/// What the take-over routes reach.
struct TakeoverRouteOptions {
  /// Who holds the Game Master role. It must outlive the router.
  GameMasterRole* game_master_role = nullptr;
  /// The players: only current players may ask to take over. It must outlive the router.
  const PlayerStore* player_store = nullptr;
  /// Called after anything changes, to broadcast the new state.
  std::function<void()> on_change;
  /// Refuses a request unless it carries a valid key: the refusal, or nullopt to go on.
  std::function<std::optional<http::Response>(const http::Request&)> reject_unless_player;
  /// Refuses a request unless it carries the Game Master key: the refusal, or nullopt to go on.
  std::function<std::optional<http::Response>(const http::Request&)> reject_unless_game_master;
};

/**
 * @brief Adds the routes for taking over as Game Master: a current player asks (`request`, which
 * returns a private claim token), the Game Master answers (`answer`), and once granted the
 * player swaps their token for the new Game Master key (`claim`). A device that was Game Master
 * can also `check` its key is still current, to go back to its Game Master link when it returns.
 * @param router The router.
 * @param options The Game Master role, the players, a change callback and the key checks.
 */
void register_takeover_routes(http::Router& router, TakeoverRouteOptions options);

}  // namespace lancade
