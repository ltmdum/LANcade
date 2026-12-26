// Multicat: what the API suite doesn't reach.
#include "multicat/multicat.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <nlohmann/json.hpp>

#include "plugins/fake-game.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;

TEST_CASE("A Multicat round with no categories chosen is played in General") {
  testing::FakeGameContext fake;
  MulticatGame game(fake.context());

  game.select_random_categories(0.5);
  game.start_round(60s);

  const auto round = game.get_state()["round"];
  CHECK(round["category"] == "General");
  CHECK(round["categories"] == nlohmann::ordered_json::array({"General"}));
}

}  // namespace
}  // namespace lancade
