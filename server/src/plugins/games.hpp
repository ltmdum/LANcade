// Every game the server is built with.
#pragma once

#include <vector>

#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Every game the server is built with, in games.ts's order, which is the catalogue's
 * order. Until LANcade#89, it also holds the games whose port hasn't landed, as their id alone,
 * so the config may name them and the order stays whatever order the ports land in.
 * @return Their definitions.
 */
[[nodiscard]] const std::vector<GameDefinition>& game_list();

}  // namespace lancade
