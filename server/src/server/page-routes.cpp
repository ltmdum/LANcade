#include "server/page-routes.hpp"

#include <string>

#include "http/file-source.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "server/access.hpp"
#include "server/context.hpp"
#include "shared/routes/local-guides.hpp"
#include "shared/utils/access-key.hpp"
#include "shared/utils/root-static-files.hpp"

namespace lancade {
namespace {

/**
 * @brief Adds the built frontend: its files, and its page at the landing pages and the invite
 * links.
 * @param router The router.
 * @param ctx The server's context.
 * @param static_dir The built frontend's folder.
 */
void register_frontend(http::Router& router, ServerContext& ctx, const std::string& static_dir) {
  const http::FileSource& files = ctx.files();
  // Built JS, CSS and images live under /assets/.
  router.files("/assets", files, static_dir + "/assets");
  // The common root-level files, by the path asked for, as Express's static reads it.
  for (const auto path : kRootStaticFiles) {
    router.get(path, [&files, static_dir](const http::Request& request) {
      return http::Response::static_file(request, files, static_dir, request.path());
    });
  }
  // The page renders whatever the URL asks for: the landing pages show "Use your invite link".
  const auto page = [&files, index = static_dir + "/index.html"](const http::Request& request) {
    return http::Response::file(request, files, index);
  };
  router.get("/", page);
  router.get("/gm", page);
  // An invite link shows the page whatever its key, but a wrong key counts against the device.
  // A Game Master link retired by a take-over or a reset goes to the player link instead.
  const auto invite_link = [&ctx, page](AccessLevel needed) {
    return [&ctx, page, needed](const http::Request& request) {
      if (auto refused = is_rate_limited(ctx, request)) {
        return *refused;
      }
      if (needed == AccessLevel::game_master &&
          ctx.game_master_role().is_retired(request.param("key"))) {
        return http::Response::redirect(player_url_after_handover(ctx));
      }
      const auto level = classify_access_key(std::string(request.param("key")),
                                             ctx.game_master_role().key(), ctx.player_key());
      if (level != AccessLevel::game_master && level != needed) {
        record_auth_failure(ctx, request);
      }
      return page(request);
    };
  };
  router.get("/p/:key", invite_link(AccessLevel::player));
  router.get("/gm/:key", invite_link(AccessLevel::game_master));
}

}  // namespace

void register_page_routes(http::Router& router, ServerContext& ctx) {
  const ServerSettings& settings = ctx.settings();
  // On an offline host phones can't reach the LANcade website, so serve the guides and videos.
  if (settings.offline_host && !settings.docs_dir.empty()) {
    register_local_guides(router, ctx.files(), settings.docs_dir);
  }
  if (!settings.static_dir.empty()) {
    register_frontend(router, ctx, settings.static_dir);
  }
}

void register_fallbacks(http::Router& router, ServerContext& ctx) {
  // Anything else is treated as a probe or a bad URL.
  router.fallback([&ctx](const http::Request& request) {
    if (request.path().starts_with("/api/")) {
      return http::Response::error(404, "not_found");
    }
    if (auto refused = is_rate_limited(ctx, request)) {
      return *refused;
    }
    record_auth_failure(ctx, request);
    return http::Response::text(404, "Not found");
  });
}

}  // namespace lancade
