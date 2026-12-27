// The game catalogue.
#include "plugins/catalogue.hpp"

#include <catch2/catch_test_macros.hpp>
#include <cstddef>
#include <nlohmann/json.hpp>

#include "plugins/fake-game.hpp"
#include "plugins/games.hpp"
#include "plugins/types.hpp"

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

TEST_CASE("Host apps' catalogue describes every game the server is built with, in its order") {
  const nlohmann::ordered_json games = catalogue()["games"];

  REQUIRE(games.size() == game_list().size());
  for (std::size_t i = 0; i < games.size(); ++i) {
    CHECK(games[i] == catalogue_entry(game_list()[i], false));
  }
}

}  // namespace
}  // namespace lancade
