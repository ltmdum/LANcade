// Everyone who has joined the game: what the API suite can't reach, since the routes check names
// first and only a session reset clears the store.
#include "shared/stores/player-store.hpp"

#include <catch2/catch_test_macros.hpp>

namespace lancade {
namespace {

TEST_CASE("A player needs a name once trimmed, and may take their own in another case") {
  PlayerStore store;
  const JoinPlayerResult alex = store.join_player({.name = "Alex"});

  const JoinPlayerResult nameless = store.join_player({.name = " "});
  const JoinPlayerResult same = store.join_player({.name = "alex", .player_id = alex.player_id});

  CHECK_FALSE(nameless.ok);
  CHECK(nameless.error == "name_required");
  CHECK(same.ok);
  CHECK(store.get_player_name(alex.player_id) == "alex");
}

TEST_CASE("Clearing the store forgets every player, and the names of those removed") {
  PlayerStore store;
  const JoinPlayerResult alex = store.join_player({.name = "Alex"});
  const JoinPlayerResult bo = store.join_player({.name = "Bo"});
  store.remove_player(alex.player_id);

  store.clear();

  CHECK(store.list_players().empty());
  CHECK_FALSE(store.has_player(bo.player_id));
  CHECK(store.get_player_name(alex.player_id) == "Unknown");
}

}  // namespace
}  // namespace lancade
