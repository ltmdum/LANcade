// Everyone who has joined the game.
#include "shared/stores/player-store.hpp"

#include <catch2/catch_test_macros.hpp>
#include <catch2/matchers/catch_matchers_string.hpp>
#include <string>
#include <vector>

#include "shared/types.hpp"

namespace lancade {
namespace {

using Catch::Matchers::Matches;

/**
 * @brief The players a store lists, as `id:name`.
 * @param store The store.
 * @return Them, in its order.
 */
std::vector<std::string> listed(const PlayerStore& store) {
  std::vector<std::string> players;
  for (const PlayerInfo& player : store.list_players()) {
    players.push_back(player.id + ":" + player.name);
  }
  return players;
}

TEST_CASE(
    "Players join under a trimmed name, by ID the server gives or a known one, listed by name") {
  PlayerStore store;

  const JoinPlayerResult zoe = store.join_player({.name = "  zoe "});
  const JoinPlayerResult alex = store.join_player({.name = "Alex", .player_id = "alex-id"});
  const JoinPlayerResult renamed = store.join_player({.name = "Zed", .player_id = zoe.player_id});

  CHECK_THAT(zoe.player_id, Matches("[0-9a-f]{16}"));
  CHECK(renamed.ok);
  CHECK(renamed.player_id == zoe.player_id);
  CHECK(alex.player_id == "alex-id");
  CHECK(listed(store) == std::vector<std::string>{"alex-id:Alex", zoe.player_id + ":Zed"});
  CHECK(store.get_player_ids() == std::vector<std::string>{zoe.player_id, "alex-id"});
  CHECK(store.has_player("alex-id"));
}

TEST_CASE("A player needs a name no other player has, in any case") {
  PlayerStore store;
  const JoinPlayerResult alex = store.join_player({.name = "Alex"});

  const JoinPlayerResult nameless = store.join_player({.name = " "});
  const JoinPlayerResult taken = store.join_player({.name = "ALEX"});
  const JoinPlayerResult same = store.join_player({.name = "alex", .player_id = alex.player_id});

  CHECK_FALSE(nameless.ok);
  CHECK(nameless.error == "name_required");
  CHECK_FALSE(taken.ok);
  CHECK(taken.error == "name_taken");
  CHECK(same.ok);
  CHECK(listed(store) == std::vector<std::string>{alex.player_id + ":alex"});
}

TEST_CASE("A removed player's name stays known for results until the store is cleared") {
  PlayerStore store;
  const JoinPlayerResult alex = store.join_player({.name = "Alex"});

  const bool removed = store.remove_player(alex.player_id);
  const bool removed_again = store.remove_player(alex.player_id);
  const std::string name_after_removal = store.get_player_name(alex.player_id);
  const bool name_free = store.join_player({.name = "Alex"}).ok;
  store.clear();

  CHECK(removed);
  CHECK_FALSE(removed_again);
  CHECK(name_after_removal == "Alex");
  CHECK(name_free);
  CHECK(store.list_players().empty());
  CHECK(store.get_player_name(alex.player_id) == "Unknown");
}

}  // namespace
}  // namespace lancade
