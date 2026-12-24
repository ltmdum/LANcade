// Telepathy, where the API suite's random deals can't pin a case down.
#include "telepathy/telepathy.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <nlohmann/json.hpp>
#include <string>

#include "plugins/fake-game.hpp"
#include "shared/stores/player-store.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;
using testing::FakeGameContext;

TEST_CASE("A card placed too early is blocked by the lowest card anyone else holds") {
  // A random 0 every time deals the deck as 2 to 100, then 1: in name order, Ada gets 2 to 8,
  // Bo 9 to 15 and Cy 16 to 22, seven each.
  FakeGameContext fake({0.0});
  const std::string ada = fake.player_store().join_player({.name = "Ada"}).player_id;
  fake.player_store().join_player({.name = "Bo"});
  const std::string cy = fake.player_store().join_player({.name = "Cy"}).player_id;
  TelepathyGame game(fake.context());
  game.start_round(60s);

  const auto placed = game.handle_action(cy, {{"type", "place"}});

  CHECK((placed && placed->reason == "round_lost"));
  const nlohmann::ordered_json loss = game.get_state()["telepathy"]["lossDetails"];
  CHECK(loss["blockedByPlayerId"] == ada);
  CHECK(loss["blockedCard"] == 2);
}

}  // namespace
}  // namespace lancade
