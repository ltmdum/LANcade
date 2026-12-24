// What a session remembers between games.
#include "shared/stores/session-store.hpp"

#include <catch2/catch_test_macros.hpp>

namespace lancade {
namespace {

TEST_CASE(
    "A fresh session allows reused words, and has no medals, used words or remembered lists") {
  const Session session;

  CHECK(session.word_reuse);
  CHECK_FALSE(session.medal_tally.has_value());
  CHECK(session.used_words.empty());
  CHECK(session.remembered.empty());
}

}  // namespace
}  // namespace lancade
