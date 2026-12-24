// lancade::Server, the library every host program embeds: the desktop program, the test host
// program, the app's native module and the beacon firmware.
#pragma once

#include <asio/io_context.hpp>
#include <functional>
#include <memory>
#include <string>
#include <vector>

#include "http/router.hpp"
#include "server/listen.hpp"
#include "server/log.hpp"
#include "server/settings.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {

/// What the server tells its host program. Each is called on the thread running `run()`; any
/// may be empty.
struct ServerCallbacks {
  /// Once it listens: where, and the invite links. Never called when it fails to start.
  std::function<void(const InviteLinks&)> started;
  /// Each log message.
  Log log;
  /// Once it has stopped, if it started: empty for a requested stop, otherwise the error.
  std::function<void(const std::string& error)> stopped;
};

/// A route a host program adds, such as the test host's clock route.
struct ExtraRoute {
  /// The method it answers.
  http::Method method = http::Method::get;
  /// Its path, such as `/__test/clock`.
  std::string pattern;
  /// What answers it.
  http::Handler handler;
};

/// What only a test host program passes; production host programs pass neither.
struct ServerOptions {
  /// The clock to use instead of the real one, such as the test host's virtual clock.
  std::shared_ptr<Clock> clock;
  /// Routes added after the API routes and before the pages.
  std::vector<ExtraRoute> extra_routes;
};

/**
 * @brief Adds what every request passes through ahead of the routes: the security headers, and
 * a 403 for any device off the LAN. A server adds it to its router first.
 * @param router The router.
 * @param settings The server's settings.
 */
void add_middleware(http::Router& router, const ServerSettings& settings);

/// The LANcade server. Settings are read and checked once `run()` starts it; it then serves on
/// one Asio event loop, on the thread that called `run()`, until it stops. It holds no global
/// state and starts no threads: a restart is a new Server, with new links and a fresh session.
class Server {
 public:
  /**
   * @brief A server, not yet started.
   * @param settings Where its settings are looked up by their environment variable names. The
   * library never reads the environment itself.
   * @param callbacks What it tells its host program.
   * @param options Test-only: a replacement clock and extra routes.
   */
  Server(SettingLookup settings, ServerCallbacks callbacks, ServerOptions options = {});

  ~Server();

  Server(const Server&) = delete;
  Server& operator=(const Server&) = delete;
  Server(Server&&) = delete;
  Server& operator=(Server&&) = delete;

  /**
   * @brief Starts the server and serves until it stops. Call it once. A bad setting, a bad
   * games config or a port in use returns the error at once, calling neither `started` nor
   * `stopped`. An exception thrown on the event loop, by a handler, timer or callback, stops the
   * server with its message.
   * @return Empty when `stop()` stopped it, otherwise the error that did, as `stopped` gets it.
   */
  std::string run();

  /// Stops the server, from any thread, at any time: once `run()` has started it, it closes
  /// every connection, calls `stopped` and returns.
  void stop();

 private:
  class Running;

  /**
   * @brief Runs the event loop until it runs out of work. An exception thrown on it stops the
   * run with the exception's message, and the loop goes on until the run has stopped.
   * @param running The run.
   */
  void serve(Running& running);

  SettingLookup settings_;
  ServerCallbacks callbacks_;
  ServerOptions options_;
  asio::io_context io_;
  /// What the current run holds; only touched on the event loop's thread.
  Running* running_ = nullptr;
};

}  // namespace lancade
