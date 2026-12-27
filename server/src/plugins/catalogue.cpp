#include "plugins/catalogue.hpp"

#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "plugins/demo-video.hpp"
#include "plugins/games.hpp"
#include "plugins/registry.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"
#include "shared/utils/json-object.hpp"

namespace lancade {
namespace {

/**
 * @brief A catalogue (`CatalogueResponse`): an entry for each game, in the order given.
 * @param games The games' definitions.
 * @param local_videos Whether their videos and stills are the server's own copies.
 * @return It.
 */
nlohmann::ordered_json catalogue_of(const std::vector<const GameDefinition*>& games,
                                    bool local_videos) {
  auto entries = nlohmann::ordered_json::array();
  for (const GameDefinition* game : games) {
    entries.push_back(catalogue_entry(*game, local_videos));
  }
  return {{"games", std::move(entries)}};
}

}  // namespace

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

nlohmann::ordered_json catalogue() {
  return catalogue_of(GameRegistry(game_list()).list_all_games(), false);
}

void register_catalogue_route(http::Router& router, CatalogueRouteOptions options) {
  router.get("/api/catalogue", [options = std::move(options)](const http::Request& request) {
    if (auto refused = options.reject_unless_player(request)) {
      return *refused;
    }
    return http::Response::json(
        200, catalogue_of(options.registry->enabled_games(), options.local_videos));
  });
}

}  // namespace lancade
