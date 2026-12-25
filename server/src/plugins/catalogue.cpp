#include "plugins/catalogue.hpp"

#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <utility>

#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "plugins/demo-video.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"
#include "shared/utils/json-object.hpp"

namespace lancade {
namespace {

/**
 * @brief Everything a screen can show about a game (`GameCatalogueEntry`), from its definition,
 * with its demo video's still.
 * @param definition The game's definition.
 * @param local_videos Whether its video and still are the server's own copies.
 * @return Its catalogue entry.
 */
nlohmann::ordered_json catalogue_entry(const GameDefinition& definition, bool local_videos) {
  const GameAbout& about = definition.about;
  std::optional<std::string> video_url = about.video_url;
  std::optional<std::string> poster_url = video_url ? demo_poster(*video_url) : std::nullopt;
  if (local_videos && video_url) {
    video_url = local_demo_video(*video_url);
    poster_url = poster_url ? std::optional(local_demo_video(*poster_url)) : std::nullopt;
  }
  return json_object({{"id", definition.id},
                      {"name", definition.name},
                      {"shortName", about.short_name},
                      {"family", about.family},
                      {"tagline", about.tagline},
                      {"howToPlay", about.how_to_play},
                      {"icon", about.icon},
                      {"videoUrl", video_url},
                      {"medals", about.medals},
                      {"minPlayers", definition.min_players},
                      {"maxPlayers", definition.max_players},
                      {"posterUrl", poster_url}});
}

}  // namespace

void register_catalogue_route(http::Router& router, CatalogueRouteOptions options) {
  router.get("/api/catalogue", [options = std::move(options)](const http::Request& request) {
    if (auto refused = options.reject_unless_player(request)) {
      return *refused;
    }
    auto games = nlohmann::ordered_json::array();
    for (const GameDefinition* game : options.registry->enabled_games()) {
      games.push_back(catalogue_entry(*game, options.local_videos));
    }
    return http::Response::json(200, {{"games", std::move(games)}});
  });
}

}  // namespace lancade
