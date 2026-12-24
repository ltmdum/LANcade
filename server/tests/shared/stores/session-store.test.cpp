// What a session remembers between games.
#include "shared/stores/session-store.hpp"

#include <catch2/catch_test_macros.hpp>
#include <fstream>
#include <nlohmann/json.hpp>
#include <string>
#include <vector>

namespace lancade {
namespace {

TEST_CASE(
    "A fresh session allows reused words, has no medals, used words or remembered lists, "
    "and offers the categories in data/categories.json") {
  const Session session;
  std::ifstream file(LANCADE_CATEGORIES_JSON);

  CHECK(session.word_reuse);
  CHECK_FALSE(session.medal_tally.has_value());
  CHECK(session.used_words.empty());
  CHECK(session.remembered.empty());
  CHECK(session.categories == nlohmann::ordered_json::parse(file).get<std::vector<std::string>>());
}

}  // namespace
}  // namespace lancade
