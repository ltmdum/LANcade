// Normalizing a word for comparison.
#include "shared/utils/normalize-word.hpp"

#include <catch2/catch_test_macros.hpp>

namespace lancade {
namespace {

TEST_CASE("normalize_word trims and lowercases a word") {
  CHECK(normalize_word("  Hello  ") == "hello");
  CHECK(normalize_word("\t\n").empty());
}

}  // namespace
}  // namespace lancade
