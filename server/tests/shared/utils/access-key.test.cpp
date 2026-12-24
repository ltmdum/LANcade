// Which access an invite link's key gives.
#include "shared/utils/access-key.hpp"

#include <catch2/catch_test_macros.hpp>
#include <optional>
#include <string>

namespace lancade {
namespace {

TEST_CASE("An access key is the Game Master's, a player's, or neither") {
  const std::string game_master = "MASTER01";
  const std::string player = "PLAYER02";

  CHECK(classify_access_key("MASTER01", game_master, player) == AccessLevel::game_master);
  CHECK(classify_access_key("PLAYER02", game_master, player) == AccessLevel::player);
  for (const auto& candidate :
       {std::optional<std::string>("UNKNOWN1"), std::optional<std::string>(),
        std::optional<std::string>("short"), std::optional<std::string>("MASTER01extra")}) {
    CHECK(classify_access_key(candidate, game_master, player) == std::nullopt);
  }
}

}  // namespace
}  // namespace lancade
