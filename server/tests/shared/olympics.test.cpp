// The medals a session awards.
#include "shared/olympics.hpp"

#include <catch2/catch_test_macros.hpp>
#include <nlohmann/json.hpp>

namespace lancade {
namespace {

TEST_CASE("A medal tally becomes JSON by name, in the order the names were added") {
  MedalTally tally;
  tally["Bo"] = {.gold = 1, .silver = 0, .bronze = 0, .total = 1};
  tally["Ada"] = {.gold = 0, .silver = 1, .bronze = 1, .total = 2};

  CHECK(nlohmann::ordered_json(tally).dump() ==
        R"({"Bo":{"gold":1,"silver":0,"bronze":0,"total":1},)"
        R"("Ada":{"gold":0,"silver":1,"bronze":1,"total":2}})");
}

}  // namespace
}  // namespace lancade
