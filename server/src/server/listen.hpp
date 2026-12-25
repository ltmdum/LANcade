// Opening the listener, and the invite links the startup lines print.
#pragma once

#include <array>
#include <asio/io_context.hpp>
#include <cstdint>
#include <memory>
#include <string>

#include "http/listener.hpp"
#include "http/router.hpp"
#include "server/context.hpp"

namespace lancade {

/// Where a server listens and its invite links: what its three startup lines print.
struct InviteLinks {
  /// The address it listens on.
  std::string address;
  /// The port it got, even when `PORT` was 0.
  std::uint16_t port = 0;
  /// The player link, `http://<address>:<port>/p/<player key>`.
  std::string player_url;
  /// The Game Master link, `http://<address>:<port>/gm/<Game Master key>`.
  std::string game_master_url;
};

/**
 * @brief Listens on an address, without accepting yet.
 * @param io The event loop.
 * @param router The routes it answers with. It must outlive the listener.
 * @param address The address.
 * @param port The port; 0 picks a free one.
 * @return The listener.
 * @throws std::runtime_error When it can't listen there, such as when the port is in use.
 */
[[nodiscard]] std::unique_ptr<http::Listener> open_listener(asio::io_context& io,
                                                            const http::Router& router,
                                                            const std::string& address,
                                                            std::uint16_t port);

/**
 * @brief Where a listener listens, and the invite links there.
 * @param listener The listener, for the port it got.
 * @param address The address it listens on, as `HOST` or the LAN gave it.
 * @param context The server's context, for its keys.
 * @return Them.
 */
[[nodiscard]] InviteLinks invite_links(const http::Listener& listener, const std::string& address,
                                       const ServerContext& context);

/**
 * @brief The three lines a host program prints once the server listens, as Node's server prints
 * them: `Listening on http://<address>:<port>`, `Player URL: <link>` and
 * `Game Master URL: <link>`. The API suite and the scripted players read the links from them.
 * @param links Where it listens, and the invite links.
 * @return The lines, without line ends.
 */
[[nodiscard]] std::array<std::string, 3> startup_lines(const InviteLinks& links);

}  // namespace lancade
