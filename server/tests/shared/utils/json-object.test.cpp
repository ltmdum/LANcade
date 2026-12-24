// Typed structs becoming JSON objects.
#include "shared/utils/json-object.hpp"

#include <catch2/catch_test_macros.hpp>
#include <optional>
#include <string>
#include <vector>

namespace lancade {
namespace {

TEST_CASE("A JSON object keeps its keys in order and leaves out empty optionals, unless nullable") {
  const std::optional<int> absent;
  const std::optional<std::string> present = "here";

  const auto json = json_object({{"count", 1},
                                 {"absent", absent},
                                 {"present", present},
                                 {"nothing", nullable(absent)},
                                 {"something", nullable(present)},
                                 {"list", std::vector<int>{1, 2}}});

  CHECK(json.dump() ==
        R"({"count":1,"present":"here","nothing":null,"something":"here","list":[1,2]})");
}

}  // namespace
}  // namespace lancade
