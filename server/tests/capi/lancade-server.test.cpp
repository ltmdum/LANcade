// The C interface: a server on a thread of its own, started, heard from and stopped through C.
#include "lancade-server.h"

#include <algorithm>
#include <catch2/catch_test_macros.hpp>
#include <catch2/matchers/catch_matchers_string.hpp>
#include <chrono>
#include <condition_variable>
#include <cstdint>
#include <functional>
#include <future>
#include <mutex>
#include <nlohmann/json.hpp>
#include <set>
#include <string>
#include <thread>
#include <utility>
#include <vector>

#include "plugins/catalogue.hpp"

namespace lancade {
namespace {

using Catch::Matchers::Matches;

/// What a server's `started` said.
struct Started {
  std::string address;
  std::uint16_t port = 0;
  std::string player_url;
  std::string game_master_url;
};

/// What a server told its caller through the C callbacks, and the threads it told it from.
struct Heard {
  std::mutex mutex;
  std::condition_variable changed;
  std::vector<Started> started;
  std::vector<std::pair<std::string, std::string>> logged;
  std::vector<std::string> stopped;
  std::set<std::thread::id> threads;
};

/**
 * @brief Records what a callback heard, and the thread that called it.
 * @param heard Where.
 * @param record What to record, called with the lock held.
 */
void record(Heard& heard, const std::function<void()>& record) {
  const std::scoped_lock lock(heard.mutex);
  record();
  heard.threads.insert(std::this_thread::get_id());
  heard.changed.notify_all();
}

/**
 * @brief Waits up to ten seconds for what a server has said to pass a check.
 * @param heard What it has said.
 * @param check The check, called with the lock held.
 * @return Whether it passed.
 */
bool wait_for(Heard& heard, const std::function<bool()>& check) {
  std::unique_lock lock(heard.mutex);
  return heard.changed.wait_for(lock, std::chrono::seconds(10), check);
}

/**
 * @brief The C callbacks, which record into `heard`.
 * @param heard Where.
 * @return Them.
 */
lancade_callbacks recorder(Heard& heard) {
  return {
      .context = &heard,
      .started =
          [](void* context, const char* address, std::uint16_t port, const char* player_url,
             const char* game_master_url) {
            auto& heard = *static_cast<Heard*>(context);
            record(heard,
                   [&] { heard.started.push_back({address, port, player_url, game_master_url}); });
          },
      .log =
          [](void* context, const char* level, const char* message) {
            auto& heard = *static_cast<Heard*>(context);
            record(heard, [&] { heard.logged.emplace_back(level, message); });
          },
      .stopped =
          [](void* context, const char* error) {
            auto& heard = *static_cast<Heard*>(context);
            record(heard, [&] { heard.stopped.emplace_back(error); });
          },
  };
}

/**
 * @brief Starts a server through the C interface, from settings a test passes as a temporary,
 * which is gone once the call ends, as a C caller may free its own.
 * @param settings Its settings, by name, in order.
 * @param callbacks Its callbacks.
 * @return The server.
 */
lancade_server* start(const std::vector<std::pair<std::string, std::string>>& settings,
                      lancade_callbacks callbacks) {
  std::vector<lancade_setting> pairs;
  pairs.reserve(settings.size());
  for (const auto& [name, value] : settings) {
    pairs.push_back({name.c_str(), value.c_str()});
  }
  return lancade_server_start(pairs.data(), pairs.size(), callbacks);
}

TEST_CASE(
    "A server started through C says where it listens and what it logs from a thread of its own, "
    "and stop ends it with one empty stopped") {
  Heard heard;
  lancade_server* server = start({{"HOST", "127.0.0.1"},
                                  {"PORT", "x"},
                                  {"PORT", "0"},
                                  {"GAMES_CONFIG_PATH", "/no/such/games.config.json"}},
                                 recorder(heard));
  REQUIRE(wait_for(heard, [&] { return !heard.started.empty(); }));
  lancade_server_stop(server);

  const Started& started = heard.started.at(0);
  const std::string base = "http://127.0.0.1:" + std::to_string(started.port);
  CHECK(heard.started.size() == 1);
  CHECK(started.address == "127.0.0.1");
  CHECK(started.port != 0);
  CHECK_THAT(started.player_url, Matches(base + "/p/[A-Z2-9]{8}"));
  CHECK_THAT(started.game_master_url, Matches(base + "/gm/[A-Z2-9]{8}"));
  const std::pair<std::string, std::string> warning{
      "warn", "GAMES_CONFIG_PATH set but file not found: /no/such/games.config.json"};
  CHECK(std::ranges::count(heard.logged, warning) == 1);
  CHECK(heard.stopped == std::vector<std::string>{""});
  CHECK(heard.threads.size() == 1);
  CHECK_FALSE(heard.threads.contains(std::this_thread::get_id()));
}

TEST_CASE(
    "A server started through C that can't start ends with stopped carrying why, and no started") {
  Heard heard;
  lancade_server* server = start({{"HOST", "127.0.0.1"}, {"PORT", "x"}}, recorder(heard));
  REQUIRE(wait_for(heard, [&] { return !heard.stopped.empty(); }));
  lancade_server_stop(server);

  CHECK(heard.started.empty());
  CHECK(heard.stopped ==
        std::vector<std::string>{R"(PORT must be a whole number from 0 to 65535 (got "x").)"});
}

TEST_CASE("A server started through C stops from another thread, even at once") {
  Heard heard;
  lancade_server* server = start({{"HOST", "127.0.0.1"}, {"PORT", "0"}}, recorder(heard));
  std::thread([server] { lancade_server_stop(server); }).join();

  CHECK(heard.stopped == std::vector<std::string>{""});
}

TEST_CASE(
    "A server started through C stops from its own callback, and its thread frees it once "
    "stopped returns") {
  /// What the callbacks share with the test: the server, once started, and what `stopped` said.
  struct Stopping {
    std::promise<lancade_server*> server;
    std::shared_future<lancade_server*> started_server = server.get_future().share();
    std::promise<void> thread_ended;
    std::string stopped;
  } stopping;
  const std::future<void> thread_ended = stopping.thread_ended.get_future();
  const lancade_callbacks callbacks{
      .context = &stopping,
      .started =
          [](void* context, const char* /*address*/, std::uint16_t /*port*/,
             const char* /*player_url*/, const char* /*game_master_url*/) {
            auto& stopping = *static_cast<Stopping*>(context);
            lancade_server_stop(stopping.started_server.get());
          },
      .log = nullptr,
      .stopped =
          [](void* context, const char* error) {
            auto& stopping = *static_cast<Stopping*>(context);
            stopping.stopped = error;
            stopping.thread_ended.set_value_at_thread_exit();
          },
  };
  stopping.server.set_value(start({{"HOST", "127.0.0.1"}, {"PORT", "0"}}, callbacks));

  REQUIRE(thread_ended.wait_for(std::chrono::seconds(10)) == std::future_status::ready);
  CHECK(stopping.stopped.empty());
}

TEST_CASE("A server started through C needs none of its callbacks") {
  lancade_server* server = start(
      {{"HOST", "127.0.0.1"}, {"PORT", "0"}, {"GAMES_CONFIG_PATH", "/no/such/games.config.json"}},
      {});
  lancade_server_stop(server);
}

TEST_CASE("The catalogue through C is the library's, as JSON the caller frees") {
  char* json = lancade_catalogue();
  const auto parsed = nlohmann::ordered_json::parse(json);
  lancade_free_string(json);
  lancade_free_string(nullptr);

  CHECK(parsed == catalogue());
}

}  // namespace
}  // namespace lancade
