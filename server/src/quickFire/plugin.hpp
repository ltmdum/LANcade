// What the server knows about Quick Fire.
#pragma once

#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Quick Fire's definition: its id, name, catalogue text as Node has it, and pre-round
 * countdown.
 * @return It.
 */
[[nodiscard]] GameDefinition quickfire_definition();

}  // namespace lancade
