// What the server knows about Last Word Standing.
#pragma once

#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Last Word Standing's definition: its id, name, catalogue text as Node has it, players
 * and pre-round countdown.
 * @return It.
 */
[[nodiscard]] GameDefinition lastwordstanding_definition();

}  // namespace lancade
