// The medals a session awards.
#include "shared/olympics.hpp"

#include <catch2/catch_test_macros.hpp>
#include <fstream>
#include <nlohmann/json.hpp>
#include <string>
#include <vector>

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

TEST_CASE("Medals are awarded by the Olympic tie rules in shared/medal-cases.json") {
  std::ifstream file(LANCADE_MEDAL_CASES_JSON);
  for (const auto& medal_case : nlohmann::ordered_json::parse(file)) {
    INFO(medal_case["name"].get<std::string>());
    // Each winner of a case wins one medal.
    nlohmann::ordered_json expected = nlohmann::ordered_json::object();
    for (const auto& [medal, names] : medal_case["medals"].items()) {
      for (const auto& name : names) {
        nlohmann::ordered_json counts = {{"gold", 0}, {"silver", 0}, {"bronze", 0}, {"total", 1}};
        counts[medal] = 1;
        expected[name.get<std::string>()] = counts;
      }
    }

    const MedalTally tally =
        award_medals(medal_case["podium"].get<std::vector<std::vector<std::string>>>(),
                     medal_case["playerCount"].get<std::size_t>());

    CHECK(nlohmann::ordered_json(tally) == expected);
  }
}

TEST_CASE("A podium ranks scores highest first, ties sharing a place, in at most three places") {
  using Podium = std::vector<std::vector<std::string>>;

  CHECK(build_podium_from_scores(
            {{"Eve", 5}, {"Bob", 20}, {"Alice", 30}, {"Charlie", 20}, {"Dave", 10}}) ==
        Podium{{"Alice"}, {"Bob", "Charlie"}, {"Dave"}});
  CHECK(build_podium_from_scores({{"Alice", 5}, {"Bob", 5}}) == Podium{{"Alice", "Bob"}});
  CHECK(build_podium_from_scores({}).empty());
}

}  // namespace
}  // namespace lancade
