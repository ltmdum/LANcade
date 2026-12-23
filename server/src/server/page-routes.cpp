#include "server/page-routes.hpp"

#include <string>

#include "http/file-source.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "http/static-path.hpp"
#include "shared/utils/root-static-files.hpp"

namespace lancade {

void register_page_routes(http::Router& router, const http::FileSource& files,
                          const std::string& static_dir) {
  if (static_dir.empty()) {
    return;
  }
  // Built JS, CSS and images live under /assets/.
  router.files("/assets", files, static_dir + "/assets");
  // The common root-level files, by the path asked for, as Express's static reads it.
  for (const auto path : kRootStaticFiles) {
    router.get(path, [&files, static_dir](const http::Request& request) {
      const auto file = http::static_file_path(static_dir, request.path());
      return file ? http::Response::file(request, files, *file) : http::Response::next();
    });
  }
  // The page renders whatever the URL asks for: the landing pages show "Use your invite link".
  const auto page = [&files, index = static_dir + "/index.html"](const http::Request& request) {
    return http::Response::file(request, files, index);
  };
  for (const auto* path : {"/", "/gm", "/p/:key", "/gm/:key"}) {
    router.get(path, page);
  }
}

void register_fallbacks(http::Router& router) {
  router.fallback([](const http::Request& request) {
    if (request.path().starts_with("/api/")) {
      return http::Response::json(404, {{"error", "not_found"}});
    }
    return http::Response::next();
  });
}

}  // namespace lancade
