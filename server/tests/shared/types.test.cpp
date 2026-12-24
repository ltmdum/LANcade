// The types every game's state is built from.
#include "shared/types.hpp"

#include <catch2/catch_test_macros.hpp>
#include <nlohmann/json.hpp>

namespace lancade {
namespace {

TEST_CASE("Players, games and lifecycle stages become JSON as Node sends them") {
  CHECK(nlohmann::ordered_json(PlayerInfo{.id = "a1", .name = "Ada"}).dump() ==
        R"({"id":"a1","name":"Ada"})");
  CHECK(nlohmann::ordered_json(GameInfo{.id = "telepathy", .name = "Telepathy"}).dump() ==
        R"({"id":"telepathy","name":"Telepathy"})");
  CHECK(nlohmann::ordered_json({LifecycleStage::lobby, LifecycleStage::playing,
                                LifecycleStage::between_rounds, LifecycleStage::complete})
            .dump() == R"(["lobby","playing","between-rounds","complete"])");
}

}  // namespace
}  // namespace lancade
