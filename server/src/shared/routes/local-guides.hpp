// The guides and demo videos an offline host serves itself.
#pragma once

#include <string>

#include "http/file-source.hpp"
#include "http/router.hpp"

namespace lancade {

/**
 * @brief Serves the server's own copy of the guides, their screenshots, the icon they show and
 * the demo videos under `/docs`, for an offline host, where phones can't reach the LANcade
 * website. Nothing else in the docs folder is served, and a missing file gets a 404 here, so it
 * never counts against the device as a bad URL. The guides get their own Content Security
 * Policy: their inline styles, and no scripts.
 * @param router The router.
 * @param files Where files are read. It must outlive the router.
 * @param docs_dir The docs folder: `games/`, `videos/` and `icon.png`.
 */
void register_local_guides(http::Router& router, const http::FileSource& files,
                           const std::string& docs_dir);

}  // namespace lancade
