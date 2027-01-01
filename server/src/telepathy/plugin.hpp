// What the server knows about Telepathy.
#pragma once

#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Telepathy's definition: its id, name, catalogue text, players and pre-round countdown.
 * @return It.
 */
[[nodiscard]] GameDefinition telepathy_definition();

}  // namespace lancade
