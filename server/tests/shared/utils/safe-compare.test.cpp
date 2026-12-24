// Comparing secrets in constant time.
#include "shared/utils/safe-compare.hpp"

#include <catch2/catch_test_macros.hpp>

namespace lancade {
namespace {

TEST_CASE("safe_compare matches only identical text, the empty text included") {
  CHECK(safe_compare("abc123", "abc123"));
  CHECK(safe_compare("", ""));
  CHECK_FALSE(safe_compare("abc123", "xyz789"));
}

TEST_CASE("safe_compare never matches text of another length") {
  CHECK_FALSE(safe_compare("short", "longer string"));
  CHECK_FALSE(safe_compare("", "notempty"));
}

}  // namespace
}  // namespace lancade
