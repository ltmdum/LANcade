// The Asio adapter: serves a Router on real sockets through Connection, within the connection
// caps.
#pragma once

#include <asio/io_context.hpp>
#include <asio/ip/tcp.hpp>
#include <asio/steady_timer.hpp>
#include <cstddef>
#include <functional>
#include <map>
#include <memory>
#include <optional>
#include <string>
#include <system_error>
#include <vector>

#include "http/limits.hpp"
#include "http/router.hpp"

namespace lancade::http {

/// How many connections a listener keeps open at once.
struct ConnectionCaps {
  /// In all: at this many it stops accepting until one closes.
  std::size_t total = kConnectionLimit;
  /// From one device: another one is closed as soon as it is accepted.
  std::size_t per_device = kDeviceConnectionLimit;
};

/// What a listener tells its owner about accepting connections.
struct ListenerCallbacks {
  /// Called once if the listening socket itself fails later, such as when the network goes away;
  /// the listener has then stopped accepting.
  std::function<void(std::error_code)> failed;
  /// Called each time accepting a connection fails while the socket still listens, such as when
  /// the process runs out of file descriptors; the listener accepts again after a short wait.
  std::function<void(std::error_code)> retrying;
};

class SocketConnection;

/**
 * @brief Turns Nagle's algorithm off on a connection, as Node's HTTP server does on each one, so
 * a small write such as a game's next state goes out at once rather than waiting for the
 * previous one's acknowledgement. The listener does this to every connection it admits.
 * @param socket The connection.
 */
void send_at_once(asio::ip::tcp::socket& socket);

/// Accepts connections on one address and serves a Router on each, on one Asio event loop. Its
/// timers read Asio's steady clock.
class Listener {
 public:
  /**
   * @brief Binds to an address and listens, without accepting yet.
   * @param io The event loop it runs on.
   * @param router The routes it answers with. It must outlive the listener.
   * @param endpoint The address and port; port 0 picks a free one.
   * @param caps The connection caps; only tests change them.
   * @throws std::system_error When it can't listen there, such as when the port is in use.
   */
  Listener(asio::io_context& io, const Router& router, const asio::ip::tcp::endpoint& endpoint,
           ConnectionCaps caps = {});

  /// Stops, closing every connection.
  ~Listener();

  Listener(const Listener&) = delete;
  Listener& operator=(const Listener&) = delete;
  Listener(Listener&&) = delete;
  Listener& operator=(Listener&&) = delete;

  /**
   * @brief Starts accepting connections.
   * @param callbacks What it calls when accepting fails.
   */
  void start(ListenerCallbacks callbacks = {});

  /**
   * @brief The address and port it listens on.
   * @return Them, with the port picked when 0 was asked for.
   */
  [[nodiscard]] asio::ip::tcp::endpoint endpoint() const;

  /// Stops accepting and closes every connection.
  void stop() noexcept;

 private:
  /// Accepts the next connection, unless stopped or at the cap.
  void accept();

  /**
   * @brief Answers a failed accept: stops when the listening socket itself is gone, otherwise
   * reports it and accepts again after a short wait.
   * @param error Why it failed.
   */
  void accept_failed(std::error_code error);

  /**
   * @brief Serves an accepted connection, or closes it when its device is at the cap.
   * @param socket The connection.
   */
  void admit(asio::ip::tcp::socket socket);

  /**
   * @brief Forgets a connection that closed, and accepts again if the cap held accepting.
   * @param socket The connection.
   * @param device Its device's address.
   */
  void release(const SocketConnection* socket, const std::string& device);

  asio::ip::tcp::acceptor acceptor_;
  /// The wait before accepting again after a failed accept; destroying it ends the wait.
  std::optional<asio::steady_timer> retry_;
  const Router& router_;
  ConnectionCaps caps_;
  ListenerCallbacks callbacks_;
  std::vector<std::shared_ptr<SocketConnection>> sockets_;
  /// Open connections by device address.
  std::map<std::string, std::size_t> per_device_;
  /// Whether an accept, or the wait before one, is in progress.
  bool accepting_ = false;
  bool stopped_ = false;
};

}  // namespace lancade::http
