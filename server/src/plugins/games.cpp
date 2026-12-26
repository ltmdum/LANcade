#include "plugins/games.hpp"

#include <string>
#include <utility>
#include <vector>

#include "alphabetRace/plugin.hpp"
#include "doubleBluff/plugin.hpp"
#include "fiveLetterWord/plugin.hpp"
#include "lastWordStanding/plugin.hpp"
#include "mindMatch/plugin.hpp"
#include "multicat/plugin.hpp"
#include "plugins/types.hpp"
#include "quickFire/plugin.hpp"
#include "telepathy/plugin.hpp"
#include "tradingExchange/plugin.hpp"
#include "undercoverAgent/plugin.hpp"

namespace lancade {
namespace {

/**
 * @brief A game whose port hasn't landed yet: the config may name it, but no server offers it.
 * A game's port replaces its entry with the game's definition, and LANcade#89 deletes this.
 * @param id The game's id.
 * @return Its definition, with no `create`.
 */
GameDefinition not_yet_ported(std::string id) {
  GameDefinition definition;
  definition.id = std::move(id);
  return definition;
}

}  // namespace

const std::vector<GameDefinition>& game_list() {
  static const std::vector<GameDefinition> games{
      telepathy_definition(),        quickfire_definition(),       multicat_definition(),
      lastwordstanding_definition(), fiveletterword_definition(),  mindmatch_definition(),
      alphabetrace_definition(),     undercoveragent_definition(), doublebluff_definition(),
      tradingexchange_definition(),  not_yet_ported("ninedash"),
  };
  return games;
}

}  // namespace lancade
