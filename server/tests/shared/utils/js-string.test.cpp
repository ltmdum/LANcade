// JavaScript's toLowerCase on UTF-8 text. Trimming is the API suite's (shared/input-validation).
#include "shared/utils/js-string.hpp"

#include <catch2/catch_test_macros.hpp>

namespace lancade {
namespace {

TEST_CASE("Text lowercases as JavaScript's toLowerCase: Σ ending a word as ς, İ as i and a dot") {
  // What Node 20 gives.
  CHECK(js_to_lower_case("ΣΑ ΑΣΑ ΑΣ Α Σ ΑΣ\u0301 ÉMILE İLKER") ==
        "σα ασα ας α σ ας\u0301 émile i\u0307lker");
  // A byte that isn't UTF-8 stays as it is.
  CHECK(js_to_lower_case("A\xFF"
                         "B") ==
        "a\xFF"
        "b");
}

}  // namespace
}  // namespace lancade
