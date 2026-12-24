#include "shared/utils/security-headers.hpp"

#include <string>

#include "http/router.hpp"

namespace lancade {
namespace {

/// Where the games' videos are hosted, on the LANcade website (so they stay out of the app).
constexpr const char* kVideoHost = "https://ltmdum.github.io";

/**
 * @brief The Content Security Policy for every response.
 * @param offline Whether the server runs on an offline host, where videos and their stills come
 * only from the server itself.
 * @return The policy.
 */
std::string content_security_policy(bool offline) {
  const std::string website = offline ? "" : std::string(" ") + kVideoHost;
  return "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:" + website +
         "; media-src 'self'" + website +
         "; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; "
         "form-action 'self'; frame-ancestors 'none'";
}

}  // namespace

void use_security_headers(http::Router& router, bool offline) {
  router.default_header("Content-Security-Policy", content_security_policy(offline));
  router.default_header("Referrer-Policy", "no-referrer");
  router.default_header("X-Content-Type-Options", "nosniff");
  router.default_header("X-Frame-Options", "DENY");
  router.default_header("X-XSS-Protection", "0");
}

}  // namespace lancade
