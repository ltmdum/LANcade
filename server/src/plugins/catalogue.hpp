// The game catalogue: what each game players can play here is, for the lobby's game cards and the
// How to play sheet.
#pragma once

#include <functional>
#include <nlohmann/json.hpp>
#include <optional>

#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "plugins/registry.hpp"
#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Everything a screen can show about a game (`GameCatalogueEntry`), from its definition,
 * with its demo video's still.
 * @param definition The game's definition.
 * @param local_videos Whether its video and still are the server's own copies.
 * @return Its catalogue entry.
 */
[[nodiscard]] nlohmann::ordered_json catalogue_entry(const GameDefinition& definition,
                                                     bool local_videos);

/**
 * @brief The catalogue of every game the server is built with, whatever the config says
 * (`CatalogueResponse`), in the game list's order, so a host app can show the games before its
 * server starts.
 * @return It.
 */
[[nodiscard]] nlohmann::ordered_json catalogue();

/// Where the catalogue route's games come from, and its key check.
struct CatalogueRouteOptions {
  /// The games players can play here: the catalogue lists the enabled ones. It must outlive the
  /// router.
  const GameRegistry* registry = nullptr;
  /// Refuses a request unless it carries a valid key: the refusal, or nullopt to go on.
  std::function<std::optional<http::Response>(const http::Request&)> reject_unless_player;
  /// Whether the videos and their stills are the server's own copies, as on an offline host.
  bool local_videos = false;
};

/**
 * @brief Adds `GET /api/catalogue` (`CatalogueResponse`), which describes each game players can
 * play here, in the config's order. It doesn't change while the server runs, so pages fetch it
 * once.
 * @param router The router.
 * @param options Where the games come from, and the key check.
 */
void register_catalogue_route(http::Router& router, CatalogueRouteOptions options);

}  // namespace lancade
