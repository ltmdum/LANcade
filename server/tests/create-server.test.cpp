// lancade::Server on loopback: starting from settings, serving, and stopping.
#include "create-server.hpp"

#include <asio/connect.hpp>
#include <asio/io_context.hpp>
#include <asio/ip/address.hpp>
#include <asio/ip/tcp.hpp>
#include <asio/read.hpp>
#include <asio/write.hpp>
#include <catch2/catch_test_macros.hpp>
#include <catch2/matchers/catch_matchers_contains.hpp>
#include <catch2/matchers/catch_matchers_string.hpp>
#include <chrono>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <functional>
#include <future>
#include <map>
#include <memory>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <system_error>
#include <thread>
#include <utility>
#include <vector>

#include "http/fake-client.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "server/fake-settings.hpp"
#include "server/listen.hpp"
#include "server/settings.hpp"
#include "temporary-folder.hpp"
#include "test-host/virtual-clock.hpp"

#ifdef __linux__
#include <netinet/in.h>
#include <sys/socket.h>
#endif

#if __has_include(<sys/resource.h>)
#include <sys/resource.h>
#include <unistd.h>
#endif

namespace lancade {
namespace {

using Catch::Matchers::Contains;
using Catch::Matchers::Matches;
using Catch::Matchers::StartsWith;
using testing::fake_settings;
using testing::SettingTable;
using testing::TemporaryFolder;

/// What a server told its host program, and what `run()` returned.
struct Heard {
  std::promise<InviteLinks> started;
  std::vector<std::string> stopped;
  std::optional<std::string> returned;
};

/**
 * @brief The callbacks that record what a server says into `heard`.
 * @param heard Where.
 * @return The callbacks.
 */
ServerCallbacks recorder(Heard& heard) {
  return {
      .started = [&heard](const InviteLinks& links) { heard.started.set_value(links); },
      .log = {},
      .stopped = [&heard](const std::string& error) { heard.stopped.push_back(error); },
  };
}

/**
 * @brief Sends one request to a server and reads its whole answer.
 * @param port The server's loopback port.
 * @param request The request line, such as `GET / HTTP/1.1`.
 * @return The answer.
 */
http::testing::Reply ask(std::uint16_t port, std::string_view request) {
  asio::io_context io;
  asio::ip::tcp::socket socket(io);
  socket.connect({asio::ip::make_address("127.0.0.1"), port});
  asio::write(socket, asio::buffer(http::testing::raw_request(request, {"Connection: close"})));
  std::string bytes;
  std::error_code end;
  asio::read(socket, asio::dynamic_buffer(bytes), end);
  return http::testing::reply(bytes);
}

TEST_CASE(
    "A server listens where its settings say, serves the frontend but no clock route, and stops on "
    "request") {
  const TemporaryFolder frontend;
  frontend.write("index.html", "<!doctype html>");
  Heard heard;
  Server server(
      fake_settings({{"HOST", "127.0.0.1"}, {"PORT", "0"}, {"STATIC_DIR", frontend.path()}}),
      recorder(heard));
  std::thread runner([&] { heard.returned = server.run(); });
  const InviteLinks links = heard.started.get_future().get();

  const auto page = ask(links.port, "GET /p/key HTTP/1.1");
  const auto clock = ask(links.port, "POST /__test/clock HTTP/1.1");
  server.stop();
  runner.join();

  const std::string base = "http://127.0.0.1:" + std::to_string(links.port);
  CHECK(links.address == "127.0.0.1");
  CHECK(links.port != 0);
  CHECK_THAT(links.player_url, Matches(base + "/p/[A-Z2-9]{8}"));
  CHECK_THAT(links.game_master_url, Matches(base + "/gm/[A-Z2-9]{8}"));
  CHECK(page.body == "<!doctype html>");
  CHECK(clock.status == 404);
  CHECK(heard.stopped == std::vector<std::string>{""});
  CHECK(heard.returned == "");
}

TEST_CASE("A device off the LAN is refused before any route") {
  http::Router router;
  add_middleware(router, {});
  router.get("/health", [](const http::Request&) { return http::Response::json(200, {}); });
  const auto request = http::testing::raw_request("GET /health HTTP/1.1");

  http::testing::FakeClient outside(router, "8.8.8.8");
  const auto refused = http::testing::reply(outside.send(request));
  http::testing::FakeClient inside(router, "::ffff:192.168.1.5");

  CHECK(refused.status == 403);
  CHECK(refused.body == "LAN access only");
  CHECK(http::testing::reply(inside.send(request)).status == 200);
}

TEST_CASE("A host program's extra routes answer ahead of the pages") {
  Heard heard;
  ServerOptions options;
  options.extra_routes.push_back({http::Method::post, "/extra", [](const http::Request&) {
                                    return http::Response::json(200, {{"extra", true}});
                                  }});
  Server server(fake_settings({{"HOST", "127.0.0.1"}, {"PORT", "0"}}), recorder(heard),
                std::move(options));
  std::thread runner([&] { heard.returned = server.run(); });
  const auto port = heard.started.get_future().get().port;

  const auto answer = ask(port, "POST /extra HTTP/1.1");
  server.stop();
  runner.join();

  CHECK(answer.body == R"({"extra":true})");
}

TEST_CASE("A server warns, and offers the built-in config's games, when its config is missing") {
  Heard heard;
  std::vector<std::pair<LogLevel, std::string>> logged;
  ServerCallbacks callbacks = recorder(heard);
  callbacks.log = [&logged](LogLevel level, std::string_view message) {
    logged.emplace_back(level, message);
  };
  Server server(fake_settings({{"HOST", "127.0.0.1"},
                               {"PORT", "0"},
                               {"GAMES_CONFIG_PATH", "/no/such/games.config.json"}}),
                std::move(callbacks));
  std::thread runner([&] { heard.returned = server.run(); });
  heard.started.get_future().get();
  server.stop();
  runner.join();

  // The machine's own networks may add warnings of their own.
  CHECK_THAT(logged, Contains(std::pair<LogLevel, std::string>{
                         LogLevel::warn,
                         "GAMES_CONFIG_PATH set but file not found: /no/such/games.config.json"}));
  CHECK(heard.returned == "");
}

TEST_CASE("A replacement clock runs follow-up work on the server's event loop") {
  Heard heard;
  std::promise<void> ran;
  ServerOptions options{.clock = std::make_shared<VirtualClock>(kClockStart), .extra_routes = {}};
  options.extra_routes.push_back(
      {http::Method::post, "/defer", [&ran, clock = options.clock](const http::Request&) {
         clock->defer([&ran] { ran.set_value(); });
         return http::Response::empty(204);
       }});
  Server server(fake_settings({{"HOST", "127.0.0.1"}, {"PORT", "0"}}), recorder(heard),
                std::move(options));
  std::thread runner([&] { heard.returned = server.run(); });
  const auto port = heard.started.get_future().get().port;

  const auto answer = ask(port, "POST /defer HTTP/1.1");
  const auto follow_up = ran.get_future().wait_for(std::chrono::seconds(5));
  server.stop();
  runner.join();

  CHECK(answer.status == 204);
  CHECK(follow_up == std::future_status::ready);
}

TEST_CASE("A bad setting, a bad config or a port in use stops the server starting, uncalled") {
  asio::io_context io;
  const asio::ip::tcp::acceptor taken(io, {asio::ip::make_address("127.0.0.1"), 0});
  const std::string port = std::to_string(taken.local_endpoint().port());
  const TemporaryFolder folder;
  folder.write("games.config.json", R"({"games":[]})");
  const std::string config = folder.file("games.config.json");
  for (const auto& [settings, error] : std::vector<std::pair<SettingTable, std::string>>{
           {{{"HOST", "0.0.0.0"}}, "HOST must be"},
           {{{"HOST", "127.0.0.1"}, {"PORT", "x"}}, "PORT must be"},
           {{{"HOST", "127.0.0.1"}, {"GAMES_CONFIG_PATH", config}}, "No games enabled"},
           {{{"HOST", "127.0.0.1"}, {"PORT", port}}, "Could not listen on 127.0.0.1:" + port},
       }) {
    Heard heard;
    Server server(fake_settings(settings), recorder(heard));

    CHECK_THAT(server.run(), StartsWith(error));
    CHECK(heard.started.get_future().wait_for(std::chrono::seconds(0)) ==
          std::future_status::timeout);
    CHECK(heard.stopped.empty());
  }
}

/// A body that throws when the connection pulls it, as a broken callback on the event loop would.
class ThrowingBody final : public http::BodySource {
 public:
  /**
   * @brief A body that fails when pulled.
   * @param fail What throws.
   */
  explicit ThrowingBody(std::function<void()> fail) : fail_(std::move(fail)) {}

  [[nodiscard]] std::optional<std::uint64_t> length() const override { return std::nullopt; }

  bool pull(std::string& /*out*/) override {
    fail_();
    return false;
  }

 private:
  std::function<void()> fail_;
};

TEST_CASE("An exception thrown on the event loop stops the server, with the error") {
  const std::vector<std::pair<std::function<void()>, std::string>> cases{
      {[] { throw std::runtime_error("broken body"); },
       "The server stopped on an error: broken body"},
      {[] { throw 1; }, "The server stopped on an error."},
  };
  for (const auto& [fail, error] : cases) {
    Heard heard;
    ServerOptions options;
    options.extra_routes.push_back({http::Method::get, "/broken", [&fail](const http::Request&) {
                                      return http::Response::streamed(
                                          200, std::make_shared<ThrowingBody>(fail));
                                    }});
    Server server(fake_settings({{"HOST", "127.0.0.1"}, {"PORT", "0"}}), recorder(heard),
                  std::move(options));
    std::thread runner([&] { heard.returned = server.run(); });
    const auto port = heard.started.get_future().get().port;

    asio::io_context io;
    asio::ip::tcp::socket socket(io);
    socket.connect({asio::ip::make_address("127.0.0.1"), port});
    asio::write(socket, asio::buffer(http::testing::raw_request("GET /broken HTTP/1.1")));
    runner.join();

    CHECK(heard.stopped == std::vector<std::string>{error});
    CHECK(heard.returned == error);
  }
}

#if __has_include(<sys/resource.h>)
/// Holds the process at the file descriptors it has open, so the next one it opens fails with
/// EMFILE, until destroyed.
class DescriptorsExhausted {
 public:
  DescriptorsExhausted() {
    getrlimit(RLIMIT_NOFILE, &saved_);
    // The lowest free descriptor: with the limit there, every free one is past it.
    const int lowest_free = dup(0);
    close(lowest_free);
    rlimit lowered = saved_;
    lowered.rlim_cur = static_cast<rlim_t>(lowest_free);
    setrlimit(RLIMIT_NOFILE, &lowered);
  }
  DescriptorsExhausted(const DescriptorsExhausted&) = delete;
  DescriptorsExhausted& operator=(const DescriptorsExhausted&) = delete;
  DescriptorsExhausted(DescriptorsExhausted&&) = delete;
  DescriptorsExhausted& operator=(DescriptorsExhausted&&) = delete;
  ~DescriptorsExhausted() { setrlimit(RLIMIT_NOFILE, &saved_); }

 private:
  rlimit saved_{};
};

TEST_CASE("A failed accept, such as with no descriptors left, is logged and tried again") {
  Heard heard;
  std::promise<std::string> retried;
  bool logged = false;
  ServerCallbacks callbacks = recorder(heard);
  // Each retry logs again; only the first is kept.
  callbacks.log = [&retried, &logged](LogLevel /*level*/, std::string_view message) {
    if (message.starts_with("Could not accept") && !std::exchange(logged, true)) {
      retried.set_value(std::string(message));
    }
  };
  Server server(fake_settings({{"HOST", "127.0.0.1"}, {"PORT", "0"}}), std::move(callbacks));
  std::thread runner([&] { heard.returned = server.run(); });
  const auto port = heard.started.get_future().get().port;
  asio::io_context io;
  // Opened first, but connected only once the server can't accept it.
  asio::ip::tcp::socket socket(io, asio::ip::tcp::v4());
  auto message = retried.get_future();
  std::future_status logged_in_time{};
  {
    const DescriptorsExhausted exhausted;
    socket.connect({asio::ip::make_address("127.0.0.1"), port});
    logged_in_time = message.wait_for(std::chrono::seconds(5));
  }

  asio::write(socket,
              asio::buffer(http::testing::raw_request("GET /x HTTP/1.1", {"Connection: close"})));
  std::string bytes;
  std::error_code end;
  asio::read(socket, asio::dynamic_buffer(bytes), end);
  server.stop();
  runner.join();

  REQUIRE(logged_in_time == std::future_status::ready);
  CHECK_THAT(message.get(), StartsWith("Could not accept a connection, trying again: "));
  CHECK(http::testing::reply(bytes).status == 404);
  CHECK(heard.stopped == std::vector<std::string>{""});
}
#endif

#ifdef __linux__
/**
 * @brief Breaks the listening socket on a loopback port, as a network going away would.
 * @param port The port.
 */
void break_listening_socket(std::uint16_t port) {
  constexpr int kMostDescriptors = 1024;
  for (int descriptor = 0; descriptor < kMostDescriptors; ++descriptor) {
    sockaddr_in address{};
    socklen_t length = sizeof(address);
    int listening = 0;
    socklen_t flag_length = sizeof(listening);
    // NOLINTNEXTLINE(cppcoreguidelines-pro-type-reinterpret-cast): the C API's sockaddr.
    if (getsockname(descriptor, reinterpret_cast<sockaddr*>(&address), &length) == 0 &&
        address.sin_family == AF_INET && ntohs(address.sin_port) == port &&
        getsockopt(descriptor, SOL_SOCKET, SO_ACCEPTCONN, &listening, &flag_length) == 0 &&
        listening != 0) {
      shutdown(descriptor, SHUT_RDWR);
    }
  }
}

TEST_CASE("A listening socket that fails later stops the server, with the error") {
  Heard heard;
  Server server(fake_settings({{"HOST", "127.0.0.1"}, {"PORT", "0"}}), recorder(heard));
  std::thread runner([&] { heard.returned = server.run(); });

  break_listening_socket(heard.started.get_future().get().port);
  runner.join();

  REQUIRE(heard.stopped.size() == 1);
  CHECK_THAT(heard.stopped[0], StartsWith("The server stopped listening: "));
  CHECK(heard.returned == heard.stopped[0]);
}
#endif

}  // namespace
}  // namespace lancade
