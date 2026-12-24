// The security headers on every response.
#pragma once

#include "http/router.hpp"

namespace lancade {

/**
 * @brief Sets the server's security headers on every response a router gives, its own 404s and
 * body refusals included. The Content Security Policy lets pages load scripts, styles, fonts
 * and data only from the server itself, and images also as `data:` URIs; the games' videos and
 * their stills may also come from the LANcade website, except on an offline host, which has no
 * internet. No plugins, framing or `<base>`, and forms submit only to the server.
 * @param router The router.
 * @param offline Whether the server runs on an offline host.
 */
void use_security_headers(http::Router& router, bool offline);

}  // namespace lancade
