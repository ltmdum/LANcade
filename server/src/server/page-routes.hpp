// What browsers load: the built frontend and the invite links, then the answers for anything
// no route took.
#pragma once

#include <string>

#include "http/file-source.hpp"
#include "http/router.hpp"

namespace lancade {

/**
 * @brief Adds what browsers load: the built frontend's files, its page at the landing pages
 * and the invite links. Add these after every API route.
 * @param router The router.
 * @param files Where files are read. It must outlive the router.
 * @param static_dir The built frontend's folder; empty adds nothing.
 */
void register_page_routes(http::Router& router, const http::FileSource& files,
                          const std::string& static_dir);

/**
 * @brief Sets the answer for anything no route took: a JSON 404 under `/api/`, otherwise the
 * router's text 404.
 * @param router The router.
 */
void register_fallbacks(http::Router& router);

}  // namespace lancade
