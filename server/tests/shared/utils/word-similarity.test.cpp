// How alike two words are, by Damerau-Levenshtein distance.
#include "shared/utils/word-similarity.hpp"

#include <catch2/catch_test_macros.hpp>

namespace lancade {
namespace {

TEST_CASE("damerau_levenshtein_distance is 0 for the same word, and the other's length for none") {
  CHECK(damerau_levenshtein_distance("apple", "apple") == 0);
  CHECK(damerau_levenshtein_distance("", "abc") == 3);
  CHECK(damerau_levenshtein_distance("abc", "") == 3);
}

TEST_CASE("damerau_levenshtein_distance counts each change, and each swap of neighbours, as one") {
  CHECK(damerau_levenshtein_distance("cat", "car") == 1);
  CHECK(damerau_levenshtein_distance("cat", "cats") == 1);
  CHECK(damerau_levenshtein_distance("cats", "cat") == 1);
  CHECK(damerau_levenshtein_distance("ab", "ba") == 1);
  CHECK(damerau_levenshtein_distance("kitten", "sitting") == 3);
}

TEST_CASE("damerau_levenshtein_distance counts UTF-16 code units, as JavaScript does") {
  CHECK(damerau_levenshtein_distance("caf\u00e9", "cafe") == 1);
  CHECK(damerau_levenshtein_distance("\u20ac", "") == 1);
  CHECK(damerau_levenshtein_distance("\U0001F600", "") == 2);
}

TEST_CASE("calculate_similarity is 1 less the distance over the longer length, 1 for no words") {
  CHECK(calculate_similarity("apple", "apple") == 1);
  CHECK(calculate_similarity("a", "b") == 0);
  CHECK(calculate_similarity("", "") == 1);
  CHECK(calculate_similarity("same", "sane") == 0.75);
  CHECK(calculate_similarity("caf\u00e9", "cafe") == 0.75);
}

}  // namespace
}  // namespace lancade
