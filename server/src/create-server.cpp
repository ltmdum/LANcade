#include "create-server.hpp"

#include <asio/io_context.hpp>
#include <asio/post.hpp>
#include <exception>
#include <memory>
#include <string>
#include <string_view>
#include <system_error>
#include <utility>

#include "http/listener.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "server/context.hpp"
#include "server/event-stream.hpp"
#include "server/game-master-routes.hpp"
#include "server/listen.hpp"
#include "server/log.hpp"
#include "server/network.hpp"
#include "server/page-routes.hpp"
#include "server/session-routes.hpp"
#include "server/settings.hpp"
#include "shared/utils/clock.hpp"
#include "shared/utils/lan-address.hpp"
#include "shared/utils/lan-addresses.hpp"
#include "shared/utils/resolve-bind-addresses.hpp"
#include "shared/utils/security-headers.hpp"

namespace lancade {
namespace {

/**
 * @brief Picks the address to listen on, warning first if the network may be shared with
 * strangers.
 * @param settings The server's settings.
 * @param log Where the warning goes.
 * @return The address.
 * @throws std::runtime_error When `HOST` isn't a private or loopback IP address, or when it
 * isn't set and there is no LAN.
 */
std::string bind_address(const ServerSettings& settings, const Log& log) {
  const auto interfaces = list_network_interfaces();
  warn_if_untrusted_network(interfaces, log);
  return resolve_bind_address(settings.explicit_host, choose_lan_addresses(interfaces));
}

}  // namespace

void add_middleware(http::Router& router, const ServerSettings& settings) {
  use_security_headers(router, settings.offline_host);
  router.before([](const http::Request& request) {
    return is_lan_address(request.client_ip()) ? http::Response::next()
                                               : http::Response::text(403, "LAN access only");
  });
}

/// Everything one run of the server holds, from its settings to its listener. Built on the
/// thread calling `run()`, used only on the event loop.
class Server::Running {
 public:
  /**
   * @brief Reads the settings and the games config, builds a fresh session and its routes, and
   * starts listening.
   * @param io The event loop.
   * @param lookup Where the settings are looked up.
   * @param options The replacement clock and extra routes, if any.
   * @param log Where log messages go.
   * @throws std::exception When a setting or the config is bad, or it can't listen.
   */
  Running(asio::io_context& io, const SettingLookup& lookup, const ServerOptions& options,
          const Log& log)
      : real_clock_(options.clock ? nullptr : std::make_shared<RealClock>(io)),
        clock_(options.clock ? options.clock : real_clock_),
        context_(read_server_settings(lookup), *clock_, log),
        address_(bind_address(context_.settings(), log)) {
    clock_->use_event_loop(io);
    add_middleware(router_, context_.settings());
    register_session_routes(router_, context_);
    register_game_master_routes(router_, context_);
    for (const auto& route : options.extra_routes) {
      router_.route(route.method, route.pattern, route.handler);
    }
    register_page_routes(router_, context_);
    register_fallbacks(router_, context_);
    listener_ = open_listener(io, router_, address_, context_.settings().port);
    listener_->start({
        .failed =
            [this](std::error_code error) {
              stop("The server stopped listening: " + error.message());
            },
        .retrying =
            [log](std::error_code error) {
              log(LogLevel::warn,
                  "Could not accept a connection, trying again: " + error.message());
            },
    });
    sweep_ = start_sweep(context_);
  }

  /**
   * @brief Where it listens, and the invite links.
   * @return Them.
   */
  [[nodiscard]] InviteLinks invite_links() const {
    return lancade::invite_links(*listener_, address_, context_);
  }

  /**
   * @brief Closes every connection and cancels every timer, so the event loop runs out of work.
   * Only the first call counts.
   * @param error Why: empty for a requested stop.
   */
  void stop(std::string error) {
    if (stopping_) {
      return;
    }
    stopping_ = true;
    error_ = std::move(error);
    listener_->stop();
    if (real_clock_) {
      real_clock_->stop();
    }
  }

  /**
   * @brief Why it stopped.
   * @return Empty for a requested stop, otherwise the error.
   */
  [[nodiscard]] const std::string& error() const { return error_; }

 private:
  /// The real clock, unless the host program replaced it.
  std::shared_ptr<RealClock> real_clock_;
  std::shared_ptr<Clock> clock_;
  ServerContext context_;
  std::string address_;
  http::Router router_;
  std::unique_ptr<http::Listener> listener_;
  /// Marks players inactive or offline, and offers take-overs, every second.
  Timer sweep_;
  std::string error_;
  bool stopping_ = false;
};

Server::Server(SettingLookup settings, ServerCallbacks callbacks, ServerOptions options)
    : settings_(std::move(settings)),
      callbacks_(std::move(callbacks)),
      options_(std::move(options)) {}

Server::~Server() = default;

std::string Server::run() {
  const Log log = [this](LogLevel level, std::string_view message) {
    if (callbacks_.log) {
      callbacks_.log(level, message);
    }
  };
  std::unique_ptr<Running> running;
  try {
    running = std::make_unique<Running>(io_, settings_, options_, log);
  } catch (const std::exception& error) {
    return error.what();
  }
  running_ = running.get();
  if (callbacks_.started) {
    callbacks_.started(running->invite_links());
  }
  serve(*running);
  running_ = nullptr;
  std::string error = running->error();
  running.reset();
  if (callbacks_.stopped) {
    callbacks_.stopped(error);
  }
  return error;
}

void Server::serve(Running& running) {
  while (true) {
    try {
      io_.run();
      return;
    } catch (const std::exception& error) {
      // The loop goes on after an exception: it closes every connection and runs out of work.
      running.stop(std::string("The server stopped on an error: ") + error.what());
    } catch (...) {
      running.stop("The server stopped on an error.");
    }
  }
}

void Server::stop() {
  asio::post(io_, [this] {
    if (running_ != nullptr) {
      running_->stop("");
    }
  });
}

}  // namespace lancade
