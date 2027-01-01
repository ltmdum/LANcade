// What the server knows about Multicat.
#pragma once

#include "plugins/types.hpp"

namespace lancade {

/**
 * @brief Multicat's definition: its id, name, catalogue text, and pre-round countdown.
 * @return It.
 */
[[nodiscard]] GameDefinition multicat_definition();

}  // namespace lancade
