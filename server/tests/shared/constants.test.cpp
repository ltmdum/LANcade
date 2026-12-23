// The constants the server shares with the frontend, generated from shared/constants.json.
#include "shared/constants.hpp"

#include <catch2/catch_test_macros.hpp>
#include <fstream>
#include <nlohmann/json.hpp>

namespace lancade {
namespace {

TEST_CASE("The shared constants have the values in shared/constants.json") {
  std::ifstream file(LANCADE_CONSTANTS_JSON);
  const auto constants = nlohmann::ordered_json::parse(file);

  CHECK(constants["MAX_PLAYER_NAME_LENGTH"] == kMaxPlayerNameLength);
  CHECK(constants["ANSWER_WITHIN_MS"] == kAnswerWithin.count());
  CHECK(constants["LOCAL_DOCS_PATH"] == kLocalDocsPath);
}

}  // namespace
}  // namespace lancade
