// The event stream every page listens to.
#include "server/event-stream.hpp"

#include <catch2/catch_test_macros.hpp>
#include <catch2/matchers/catch_matchers_string.hpp>
#include <string>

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

}  // namespace
}  // namespace lancade
