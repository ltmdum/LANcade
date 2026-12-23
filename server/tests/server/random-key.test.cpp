// The access keys in the invite links.
#include "server/random-key.hpp"

#include <catch2/catch_test_macros.hpp>
#include <string>
#include <string_view>

namespace lancade {
namespace {

TEST_CASE(
    "An access key has the length asked for, from letters and digits that can't be confused") {
  const std::string key = random_key(12);

  CHECK(key.size() == 12);
  CHECK(key.find_first_not_of("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") == std::string::npos);
  CHECK(random_key(12) != key);
}

}  // namespace
}  // namespace lancade
