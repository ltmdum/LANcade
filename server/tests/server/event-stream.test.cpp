// The event stream every page listens to.
#include "server/event-stream.hpp"

#include <catch2/catch_test_macros.hpp>
#include <catch2/matchers/catch_matchers_string.hpp>
#include <list>
#include <string>

#include "http/fake-client.hpp"
#include "server/fake-server.hpp"

namespace lancade {
namespace {

using Catch::Matchers::ContainsSubstring;
using Catch::Matchers::StartsWith;
using testing::FakeServer;

TEST_CASE("An event stream opens with either key, sending the state, and refuses any other") {
  FakeServer server;

  const std::string refused = server.open("/api/events?key=WRONGKEY");
  const std::string game_master =
      server.open("/api/events?key=" + server.context().game_master_role().key() + "&page=p1");

  CHECK_THAT(refused, StartsWith("HTTP/1.1 401 Unauthorized\r\n"));
  CHECK_THAT(refused, ContainsSubstring("\r\n\r\nUnauthorized"));
  CHECK_THAT(game_master, StartsWith("HTTP/1.1 200 OK\r\n"));
  CHECK_THAT(game_master, ContainsSubstring("event: state\ndata: {"));
}

TEST_CASE("An event stream past the 25 open in all is refused with 503") {
  FakeServer server;
  const std::string request = http::testing::raw_request(
      "GET /api/events?key=" + server.context().player_key() + " HTTP/1.1");
  // Five devices with five streams each, held open.
  std::list<http::testing::FakeClient> devices;
  for (int device = 1; device <= 5; ++device) {
    for (int stream = 0; stream < 5; ++stream) {
      devices.emplace_back(server.router(), "192.168.1." + std::to_string(device)).send(request);
    }
  }

  http::testing::FakeClient sixth(server.router(), "192.168.1.6");
  const auto refused = http::testing::reply(sixth.send(request));

  CHECK(refused.status == 503);
  CHECK(refused.body == R"({"error":"server_busy"})");
}

}  // namespace
}  // namespace lancade
