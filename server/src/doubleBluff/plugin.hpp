// What the server knows about Double Bluff.
#pragma once

#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Double Bluff's definition: its id, name, catalogue text, and fewest players.
 * @return It.
 */
[[nodiscard]] GameDefinition doublebluff_definition();

}  // namespace lancade
