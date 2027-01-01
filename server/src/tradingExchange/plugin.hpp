// What the server knows about Trading Exchange.
#pragma once

#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Trading Exchange's definition: its id, name, catalogue text, and players.
 * @return It.
 */
[[nodiscard]] GameDefinition tradingexchange_definition();

}  // namespace lancade
