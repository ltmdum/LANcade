// JavaScript's toLowerCase and toUpperCase on UTF-8 text. Trimming is the API suite's
// (shared/input-validation).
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

TEST_CASE("Text uppercases as JavaScript's toUpperCase: ß as SS, ŉ as ʼN, ᾳ as ΑΙ") {
  // What Node 20 gives.
  CHECK(js_to_upper_case("straße café ŉ ᾳ ﬁ ǆ ı ſ") == "STRASSE CAFÉ ʼN ΑΙ FI Ǆ I S");
  // A byte that isn't UTF-8 stays as it is.
  CHECK(js_to_upper_case("a\xFF"
                         "b") ==
        "A\xFF"
        "B");
}

TEST_CASE("A word's first character uppercases as JavaScript's word[0].toUpperCase()") {
  CHECK(js_first_to_upper_case("ſun") == "S");
  CHECK(js_first_to_upper_case("ßa") == "SS");
  CHECK(js_first_to_upper_case("").empty());
}

}  // namespace
}  // namespace lancade
