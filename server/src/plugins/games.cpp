#include "plugins/games.hpp"

#include <vector>

#include "alphabetRace/plugin.hpp"
#include "doubleBluff/plugin.hpp"
#include "fiveLetterWord/plugin.hpp"
#include "lastWordStanding/plugin.hpp"
#include "mindMatch/plugin.hpp"
#include "multicat/plugin.hpp"
#include "ninedash/plugin.hpp"
#include "plugins/types.hpp"
#include "quickFire/plugin.hpp"
#include "telepathy/plugin.hpp"
#include "tradingExchange/plugin.hpp"
#include "undercoverAgent/plugin.hpp"

namespace lancade {

const std::vector<GameDefinition>& game_list() {
  static const std::vector<GameDefinition> games{
      telepathy_definition(),        quickfire_definition(),       multicat_definition(),
      lastwordstanding_definition(), fiveletterword_definition(),  mindmatch_definition(),
      alphabetrace_definition(),     undercoveragent_definition(), doublebluff_definition(),
      tradingexchange_definition(),  ninedash_definition(),
  };
  return games;
}

}  // namespace lancade
