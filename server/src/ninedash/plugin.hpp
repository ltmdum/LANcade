// What the server knows about Nine Dash.
#pragma once

#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Nine Dash's definition: its id, name, catalogue text as Node has it, and pre-round
 * countdown.
 * @return It.
 */
[[nodiscard]] GameDefinition ninedash_definition();

}  // namespace lancade
