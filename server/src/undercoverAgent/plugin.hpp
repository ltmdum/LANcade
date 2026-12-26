// What the server knows about Undercover Agent.
#pragma once

#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Undercover Agent's definition: its id, name, catalogue text as Node has it, and fewest
 * players.
 * @return It.
 */
[[nodiscard]] GameDefinition undercoveragent_definition();

}  // namespace lancade
