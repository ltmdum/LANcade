// What the server knows about Mind Match.
#pragma once

#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Mind Match's definition: its id, name, catalogue text, and players.
 * @return It.
 */
[[nodiscard]] GameDefinition mindmatch_definition();

}  // namespace lancade
