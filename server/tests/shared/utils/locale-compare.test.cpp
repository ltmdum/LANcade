// Sorting names as Node's localeCompare does.
#include "shared/utils/locale-compare.hpp"

#include <algorithm>
#include <catch2/catch_test_macros.hpp>
#include <string>
#include <vector>

namespace lancade {
namespace {

TEST_CASE("Names sort as Node's localeCompare sorts them: case only breaks ties, lower first") {
  std::vector<std::string> names{"ALEX", "Alexa", "a-b", "Ab", "a b", "alex", "aB",  "a1", "a_b",
                                 "ab",   "alexa", "Bob", "~x", "9",   "a\tb", "bob", "Al"};

  std::ranges::stable_sort(
      names, [](const std::string& a, const std::string& b) { return locale_compare(a, b) < 0; });

  // The order Node 20 gives.
  CHECK(names == std::vector<std::string>{"~x", "9", "a\tb", "a b", "a_b", "a-b", "a1", "ab", "aB",
                                          "Ab", "Al", "alex", "ALEX", "alexa", "Alexa", "bob",
                                          "Bob"});
  CHECK(locale_compare("a\x01"
                       "b",
                       "ab") == 0);
}

}  // namespace
}  // namespace lancade
