// Which games a server offers.
#include "plugins/registry.hpp"

#include <algorithm>
#include <catch2/catch_test_macros.hpp>
#include <iterator>
#include <string>
#include <vector>

#include "plugins/fake-game.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"

namespace lancade {
namespace {

/**
 * @brief Two games that can be played and one whose port hasn't landed, in that list order.
 * @return Their definitions.
 */
std::vector<GameDefinition> some_games() {
  GameDefinition unported;
  unported.id = "later";
  return {testing::fake_definition("first", "First"), unported,
          testing::fake_definition("second", "Second")};
}

/**
 * @brief The ids of some games.
 * @param games The games' definitions.
 * @return Their ids, in order.
 */
std::vector<std::string> ids_of(const std::vector<const GameDefinition*>& games) {
  std::vector<std::string> ids;
  std::ranges::transform(games, std::back_inserter(ids), &GameDefinition::id);
  return ids;
}

TEST_CASE("A registry offers the configured games it can play, in the config's order") {
  const auto games = some_games();
  GameRegistry registry(games);

  const auto unknown = registry.set_enabled_games({"second", "chess", "later", "first", "second"});

  CHECK(unknown == std::vector<std::string>{"chess"});
  CHECK(ids_of(registry.enabled_games()) == std::vector<std::string>{"second", "first"});
  const auto listed = registry.list_enabled_games();
  REQUIRE(listed.size() == 2);
  CHECK(listed[0].id == "second");
  CHECK(listed[0].name == "Second");
  CHECK(registry.get_default_game_id() == "second");
  CHECK(registry.is_enabled("first"));
  CHECK_FALSE(registry.is_enabled("later"));
  CHECK(registry.get_game("first") == games.data());
  CHECK(registry.get_game("later") == nullptr);
  CHECK(registry.get_all_registered_ids() == std::vector<std::string>{"first", "later", "second"});
  CHECK(ids_of(registry.list_all_games()) == std::vector<std::string>{"first", "second"});
}

TEST_CASE("A registry with no game enabled has no default game") {
  const auto games = some_games();
  GameRegistry registry(games);

  registry.set_enabled_games({"later"});

  CHECK(registry.enabled_games().empty());
  CHECK(registry.get_default_game_id().empty());
}

}  // namespace
}  // namespace lancade
