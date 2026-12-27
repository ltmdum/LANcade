// The C interface over lancade::Server: each server runs on a thread of its own, which the
// library itself never starts.
#include "lancade-server.h"

#include <algorithm>
#include <array>
#include <cstddef>
#include <memory>
#include <span>
#include <string>
#include <string_view>
#include <thread>
#include <utility>

#include "create-server.hpp"
#include "plugins/catalogue.hpp"
#include "server/listen.hpp"
#include "server/log.hpp"
#include "server/settings.hpp"

namespace {

/// Each log level's name, in `LogLevel`'s order, as `console`'s methods are named.
constexpr std::array<const char*, 3> kLevelNames{"info", "warn", "error"};

/**
 * @brief The library's callbacks, which pass what the server says on to the C ones. They leave
 * `stopped` to the server's thread, which reports what `run()` returns, early errors included.
 * @param callbacks The C callbacks.
 * @return Them.
 */
lancade::ServerCallbacks server_callbacks(const lancade_callbacks& callbacks) {
  return {
      .started =
          [callbacks](const lancade::InviteLinks& links) {
            if (callbacks.started != nullptr) {
              callbacks.started(callbacks.context, links.address.c_str(), links.port,
                                links.player_url.c_str(), links.game_master_url.c_str());
            }
          },
      .log =
          [callbacks](lancade::LogLevel level, std::string_view message) {
            if (callbacks.log != nullptr) {
              callbacks.log(callbacks.context, kLevelNames.at(static_cast<std::size_t>(level)),
                            std::string(message).c_str());
            }
          },
      .stopped = {},
  };
}

}  // namespace

/// A server the C interface started, and the thread it runs on. Destroying it stops the server
/// and waits for the thread.
struct lancade_server {
 public:
  /**
   * @brief Starts a server on a new thread.
   * @param settings Its settings.
   * @param callbacks What it tells the program that started it.
   */
  lancade_server(lancade::SettingTable settings, const lancade_callbacks& callbacks)
      : server_(lancade::table_lookup(std::move(settings)), server_callbacks(callbacks)),
        thread_([this, callbacks] {
          const std::string error = server_.run();
          if (callbacks.stopped != nullptr) {
            callbacks.stopped(callbacks.context, error.c_str());
          }
        }) {}

  ~lancade_server() {
    server_.stop();
    thread_.join();
  }

  lancade_server(const lancade_server&) = delete;
  lancade_server& operator=(const lancade_server&) = delete;
  lancade_server(lancade_server&&) = delete;
  lancade_server& operator=(lancade_server&&) = delete;

 private:
  lancade::Server server_;
  std::thread thread_;
};

lancade_server* lancade_server_start(const lancade_setting* settings, size_t setting_count,
                                     lancade_callbacks callbacks) {
  lancade::SettingTable table;
  for (const lancade_setting& setting : std::span(settings, setting_count)) {
    table[setting.name] = setting.value;
  }
  return std::make_unique<lancade_server>(std::move(table), callbacks).release();
}

void lancade_server_stop(lancade_server* server) {
  const std::unique_ptr<lancade_server> stopping(server);
}

char* lancade_catalogue() {
  const std::string json = lancade::catalogue().dump();
  auto copy = std::make_unique<char[]>(json.size() + 1);
  std::ranges::copy(json, copy.get());
  return copy.release();
}

void lancade_free_string(char* string) { const std::unique_ptr<char[]> freeing(string); }
