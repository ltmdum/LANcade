// The Asio adapter's connection caps, on loopback sockets.
#include "http/listener.hpp"

#include <array>
#include <asio/connect.hpp>
#include <asio/io_context.hpp>
#include <asio/ip/address.hpp>
#include <asio/ip/tcp.hpp>
#include <asio/write.hpp>
#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <cstddef>
#include <functional>
#include <string>
#include <system_error>
#include <vector>

#include "fake-client.hpp"
#include "http/limits.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"

namespace lancade::http {
namespace {

using namespace std::chrono_literals;
using asio::ip::tcp;

/// Every loopback connection comes from this one device.
const tcp::endpoint kLoopback(asio::ip::make_address("127.0.0.1"), 0);

/**
 * @brief Runs the event loop until something holds, or a few seconds pass.
 * @param io The event loop.
 * @param done What to wait for.
 * @param limit How long to wait at most.
 * @return Whether it holds.
 */
bool run_until(asio::io_context& io, const std::function<bool()>& done,
               SteadyClock::duration limit = 5s) {
  const TimePoint give_up = SteadyClock::now() + limit;
  while (!done() && SteadyClock::now() < give_up) {
    io.restart();
    io.run_for(10ms);
  }
  return done();
}

/**
 * @brief Opens connections to a listener, without running its event loop.
 * @param io The event loop the sockets use.
 * @param listener The listener.
 * @param count How many.
 * @return The open sockets.
 */
std::vector<tcp::socket> open_connections(asio::io_context& io, const Listener& listener,
                                          std::size_t count) {
  std::vector<tcp::socket> sockets;
  for (std::size_t index = 0; index < count; ++index) {
    sockets.emplace_back(io).connect(listener.endpoint());
  }
  return sockets;
}

/**
 * @brief Sends `GET /health` on a socket, and reads what has arrived once anything has.
 * @param io The event loop.
 * @param socket The socket.
 * @return What arrived, or empty when nothing did within the time given.
 * @param limit How long to wait.
 */
std::string ask_health(asio::io_context& io, tcp::socket& socket,
                       SteadyClock::duration limit = 5s) {
  asio::write(socket, asio::buffer(testing::raw_request("GET /health HTTP/1.1")));
  if (!run_until(io, [&socket] { return socket.available() > 0; }, limit)) {
    return "";
  }
  std::array<char, 1024> buffer{};
  return {buffer.data(), socket.read_some(asio::buffer(buffer))};
}

/**
 * @brief Whether the server has closed a socket.
 * @param socket The socket, in non-blocking mode.
 * @return True once a read finds the end.
 */
bool ended(tcp::socket& socket) {
  std::array<char, 1> byte{};
  std::error_code error;
  socket.read_some(asio::buffer(byte), error);
  return error == asio::error::eof || error == asio::error::connection_reset;
}

/**
 * @brief A router with one JSON route, `GET /health`.
 * @return The router.
 */
Router health_router() {
  Router router;
  router.get("/health", [](const Request&) { return Response::json(200, {{"ok", true}}); });
  return router;
}

TEST_CASE(
    "The listener stops accepting at 64 open connections, and accepts again once one closes") {
  asio::io_context io;
  const Router router = health_router();
  // Loopback is one device, so this test lifts the per-device cap to the total.
  Listener listener(io, router, kLoopback,
                    {.total = kConnectionLimit, .per_device = kConnectionLimit});
  listener.start();
  std::vector<tcp::socket> sockets = open_connections(io, listener, kConnectionLimit + 1);

  CHECK(ask_health(io, sockets.back(), 200ms).empty());
  sockets.front().close();
  CHECK(ask_health(io, sockets.back()).starts_with("HTTP/1.1 200 OK"));
}

TEST_CASE("The listener closes a 17th connection from one device, and keeps the 16 open") {
  asio::io_context io;
  const Router router = health_router();
  Listener listener(io, router, kLoopback);
  listener.start();
  std::vector<tcp::socket> sockets = open_connections(io, listener, kDeviceConnectionLimit + 1);
  tcp::socket& extra = sockets.back();
  extra.non_blocking(true);

  CHECK(run_until(io, [&extra] { return ended(extra); }));
  CHECK(ask_health(io, sockets[kDeviceConnectionLimit - 1]).starts_with("HTTP/1.1 200 OK"));
}

}  // namespace
}  // namespace lancade::http
