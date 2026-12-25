// The game catalogue.
#include "plugins/catalogue.hpp"

#include <catch2/catch_test_macros.hpp>

#include "plugins/fake-game.hpp"
#include "plugins/types.hpp"
#include "server/fake-server.hpp"

namespace lancade {
namespace {

TEST_CASE("On an offline host, a video from elsewhere stays where it is with no still") {
  GameDefinition elsewhere = testing::fake_definition("elsewhere", "Elsewhere");
  elsewhere.about.video_url = "https://example.com/videos/other.mp4";
  const GameDefinition none = testing::fake_definition("none", "None");

  const auto entry = catalogue_entry(elsewhere, true);

  CHECK(entry["videoUrl"] == "https://example.com/videos/other.mp4");
  CHECK_FALSE(entry.contains("posterUrl"));
  CHECK_FALSE(catalogue_entry(none, true).contains("videoUrl"));
  CHECK_FALSE(catalogue_entry(none, false).contains("posterUrl"));
}

// The API suite's catalogue file checks this too, once every game is ported (LANcade#89).
TEST_CASE("The catalogue needs a valid key") {
  testing::FakeServer server;

  CHECK(server.get("/api/catalogue?key=WRONGKEY").status == 401);
}

}  // namespace
}  // namespace lancade
