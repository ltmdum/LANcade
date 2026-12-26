// What the server knows about Double Bluff.
#pragma once

#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Double Bluff's definition: its id, name, catalogue text as Node has it, and fewest
 * players.
 * @return It.
 */
[[nodiscard]] GameDefinition doublebluff_definition();

}  // namespace lancade
