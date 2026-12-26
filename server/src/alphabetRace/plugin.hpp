// What the server knows about Alphabet Race.
#pragma once

#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Alphabet Race's definition: its id, name, catalogue text as Node has it, players and
 * pre-round countdown.
 * @return It.
 */
[[nodiscard]] GameDefinition alphabetrace_definition();

}  // namespace lancade
