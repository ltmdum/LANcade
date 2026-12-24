#include "shared/routes/word-reuse.hpp"

#include <memory>
#include <nlohmann/json.hpp>
#include <utility>

#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "shared/utils/json-object.hpp"

namespace lancade {

void register_word_reuse_routes(http::Router& router, WordReuseRouteOptions options) {
  const auto shared = std::make_shared<WordReuseRouteOptions>(std::move(options));
  router.get("/api/game-master/word-reuse", [shared](const http::Request& request) {
    if (auto refused = shared->reject_unless_game_master(request)) {
      return *refused;
    }
    return http::Response::json(200, {{"enabled", shared->session->word_reuse}});
  });
  router.put("/api/game-master/word-reuse", [shared](const http::Request& request) {
    if (auto refused = shared->reject_unless_game_master(request)) {
      return *refused;
    }
    const auto* enabled = json_field(request.body(), "enabled");
    if (enabled == nullptr || !enabled->is_boolean()) {
      return http::Response::error(400, "invalid_value");
    }
    shared->session->word_reuse = enabled->get<bool>();
    return http::Response::json(200, {{"ok", true}, {"enabled", shared->session->word_reuse}});
  });
}

}  // namespace lancade
