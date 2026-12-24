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

TEST_CASE("An accented letter sorts with its own letter, its accent breaking ties before case") {
  std::vector<std::string> names{"Zoe",     "Alex",  "Émile",  "Eve",         "emile", "Emile",
                                 "émile",   "Oscar", "Straße", "Ẓoe",         "Σοφία", "Bob",
                                 "Strasse", "éa",    "eá",     "Ana\u00ADis", "Anais"};

  std::ranges::stable_sort(
      names, [](const std::string& a, const std::string& b) { return locale_compare(a, b) < 0; });

  // The order Node 20 gives: a soft hyphen is ignored, so "Ana\u00ADis" ties with "Anais".
  CHECK(names == std::vector<std::string>{"Alex", "Ana\u00ADis", "Anais", "Bob", "eá", "éa",
                                          "emile", "Emile", "émile", "Émile", "Eve", "Oscar",
                                          "Strasse", "Straße", "Zoe", "Ẓoe", "Σοφία"});
  // A byte that isn't UTF-8 sorts as the character it would be alone, past ASCII.
  CHECK(locale_compare("\xFF", "z") > 0);
}

}  // namespace
}  // namespace lancade
