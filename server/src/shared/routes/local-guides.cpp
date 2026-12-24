#include "shared/routes/local-guides.hpp"

#include <string>
#include <utility>

#include "http/file-source.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "shared/constants.hpp"

namespace lancade {
namespace {

/// The guides' own Content Security Policy. They are plain pages, each with its own inline
/// `<style>`, so they may use inline styles, but they run no scripts and load nothing from
/// anywhere else.
constexpr const char* kGuideContentSecurityPolicy =
    "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src 'self'; "
    "media-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

}  // namespace

void register_local_guides(http::Router& router, const http::FileSource& files,
                           const std::string& docs_dir) {
  http::Router docs;
  docs.default_header("Content-Security-Policy", kGuideContentSecurityPolicy);
  docs.files("/games", files, docs_dir + "/games");
  docs.files("/videos", files, docs_dir + "/videos");
  docs.get("/icon.png", [&files, icon = docs_dir + "/icon.png"](const http::Request& request) {
    return http::Response::file(request, files, icon);
  });
  docs.fallback([](const http::Request&) { return http::Response::text(404, "Not found"); });
  router.mount(kLocalDocsPath, std::move(docs));
}

}  // namespace lancade
