// Every game the server is built with.
#pragma once

#include <vector>

#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Every game the server is built with, in games.ts's order, which is the catalogue's
 * order.
 * @return Their definitions.
 */
[[nodiscard]] const std::vector<GameDefinition>& game_list();

}  // namespace lancade
