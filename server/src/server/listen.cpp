#include "server/listen.hpp"

#include <asio/io_context.hpp>
#include <asio/ip/address.hpp>
#include <asio/ip/tcp.hpp>
#include <cstdint>
#include <memory>
#include <stdexcept>
#include <string>
#include <system_error>

#include "http/listener.hpp"
#include "http/router.hpp"
#include "server/context.hpp"

namespace lancade {

std::unique_ptr<http::Listener> open_listener(asio::io_context& io, const http::Router& router,
                                              const std::string& address, std::uint16_t port) {
  try {
    return std::make_unique<http::Listener>(
        io, router, asio::ip::tcp::endpoint(asio::ip::make_address(address), port));
  } catch (const std::system_error& error) {
    throw std::runtime_error("Could not listen on " + address + ":" + std::to_string(port) + ": " +
                             error.code().message());
  }
}

InviteLinks invite_links(const http::Listener& listener, const std::string& address,
                         const ServerContext& context) {
  const std::uint16_t port = listener.endpoint().port();
  // As Node prints it, even for an IPv6 address: no brackets.
  const std::string base = "http://" + address + ":" + std::to_string(port);
  return {address, port, base + "/p/" + context.player_key(),
          base + "/gm/" + context.game_master_role().key()};
}

}  // namespace lancade
