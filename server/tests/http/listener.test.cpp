// The Asio adapter's connection caps, on loopback sockets.
#include "http/listener.hpp"

#include <array>
#include <asio/connect.hpp>
#include <asio/io_context.hpp>
#include <asio/ip/address.hpp>
#include <asio/ip/tcp.hpp>
#include <asio/socket_base.hpp>
#include <asio/write.hpp>
#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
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

/**
 * @brief Opens a connection to a listener and sends a request on it, without running the event
 * loop.
 * @param io The event loop the socket uses.
 * @param listener The listener.
 * @param line The request line, e.g. `GET /health HTTP/1.1`.
 * @return The socket.
 */
tcp::socket send_request(asio::io_context& io, const Listener& listener, std::string_view line) {
  tcp::socket socket(io);
  socket.connect(listener.endpoint());
  asio::write(socket, asio::buffer(testing::raw_request(line)));
  return socket;
}

/// A body with nothing to send until a while after it starts, when it is due: only a tick at its
/// deadline can let it end. It keeps the wake it is given, and counts its pulls.
class LateBody final : public BodySource {
 public:
  /**
   * @brief A body due some time after it starts.
   * @param delay How long after.
   */
  explicit LateBody(SteadyClock::duration delay) : delay_(delay) {}

  /// @copydoc BodySource::length
  [[nodiscard]] std::optional<std::uint64_t> length() const override { return kText.size(); }

  /// @copydoc BodySource::pull
  /// Nothing until it is due, then `kText`, which ends it.
  bool pull(std::string& out) override {
    ++pulls_;
    if (!due_) {
      return true;
    }
    out += kText;
    return false;
  }

  /// @copydoc BodySource::start
  /// It is due `delay` after `now`.
  void start(TimePoint now, const std::function<void()>& wake) override {
    due_at_ = now + delay_;
    wake_ = wake;
  }

  /// @copydoc BodySource::deadline
  /// When it is due, until a tick finds it due.
  [[nodiscard]] std::optional<TimePoint> deadline() const override {
    return due_ ? std::nullopt : std::optional(due_at_);
  }

  /// @copydoc BodySource::tick
  /// It is due from its deadline on.
  void tick(TimePoint now) override { due_ = due_ || now >= due_at_; }

  /// What it sends once due.
  static constexpr std::string_view kText = "due";

  /**
   * @brief How many times it was pulled.
   * @return The count.
   */
  [[nodiscard]] int pulls() const { return pulls_; }

  /// Calls the wake it was given at its start.
  void wake() const { wake_(); }

 private:
  SteadyClock::duration delay_;
  TimePoint due_at_;
  bool due_ = false;
  int pulls_ = 0;
  std::function<void()> wake_;
};

/**
 * @brief A router with one route, `GET /late`, that answers with a body.
 * @param body The body.
 * @return The router.
 */
Router late_router(const std::shared_ptr<LateBody>& body) {
  Router router;
  router.get("/late", [body](const Request&) { return Response::streamed(200, body); });
  return router;
}

/// A body that never ends, so the server is always still writing it.
class EndlessBody final : public BodySource {
 public:
  [[nodiscard]] std::optional<std::uint64_t> length() const override { return std::nullopt; }

  bool pull(std::string& out) override {
    out.append(std::size_t{64} * 1024, 'x');
    return true;
  }
};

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

TEST_CASE("send_at_once turns Nagle's algorithm off on a connection, as Node's HTTP server does") {
  asio::io_context io;
  tcp::acceptor acceptor(io, kLoopback);
  tcp::socket client(io);
  client.connect(acceptor.local_endpoint());
  tcp::socket served = acceptor.accept();

  send_at_once(served);

  tcp::no_delay option;
  served.get_option(option);
  CHECK(option.value());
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

TEST_CASE("The listener frees a connection's place once its client resets it mid-response") {
  asio::io_context io;
  Router router = health_router();
  router.get("/endless", [](const Request&) {
    return Response::streamed(200, std::make_shared<EndlessBody>());
  });
  Listener listener(io, router, kLoopback, {.total = 1, .per_device = 1});
  listener.start();
  tcp::socket reader = send_request(io, listener, "GET /endless HTTP/1.1");
  REQUIRE(run_until(io, [&reader] { return reader.available() > 0; }));

  // Closing with no linger resets the connection while the server writes to it.
  reader.set_option(asio::socket_base::linger(true, 0));
  reader.close();
  tcp::socket next(io);
  next.connect(listener.endpoint());

  CHECK(ask_health(io, next).starts_with("HTTP/1.1 200 OK"));
}

TEST_CASE("The listener ticks a connection at its deadline, so a body due then is sent") {
  asio::io_context io;
  const Router router = late_router(std::make_shared<LateBody>(10ms));
  Listener listener(io, router, kLoopback);
  listener.start();
  tcp::socket client = send_request(io, listener, "GET /late HTTP/1.1");

  const std::string tail = std::string("\r\n\r\n").append(LateBody::kText);
  std::string received;
  CHECK(run_until(io, [&client, &received, &tail] {
    std::array<char, 1024> buffer{};
    if (client.available() > 0) {
      received.append(buffer.data(), client.read_some(asio::buffer(buffer)));
    }
    return received.ends_with(tail);
  }));
}

TEST_CASE("A body that wakes its connection after the listener stopped is pulled no more") {
  asio::io_context io;
  const auto body = std::make_shared<LateBody>(1h);
  const Router router = late_router(body);
  Listener listener(io, router, kLoopback);
  listener.start();
  const tcp::socket client = send_request(io, listener, "GET /late HTTP/1.1");
  REQUIRE(run_until(io, [&body] { return body->pulls() > 0; }));
  const int pulls = body->pulls();

  // The first wake's step runs before the stop's aborted read lets the connection go, so it finds
  // the socket closed; the second's runs after, so it finds the connection gone.
  body->wake();
  listener.stop();
  body->wake();
  io.restart();
  io.poll();

  CHECK(body->pulls() == pulls);
}

}  // namespace
}  // namespace lancade::http
