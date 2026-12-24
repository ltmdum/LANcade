// What the lifecycle stages allow.
#pragma once

#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Whether the Game Master may switch to another game: only before the current game
 * starts or once it is complete. While it is underway, the Game Master must end it first.
 * @param game The current game.
 * @return True in the lobby or complete stage.
 */
[[nodiscard]] bool can_switch_games(const Game& game);

}  // namespace lancade
