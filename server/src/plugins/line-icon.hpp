// The frame every game's icon shares.
#pragma once

#include <string>
#include <string_view>

namespace lancade {

/**
 * @brief Wraps SVG shapes in the frame every game icon shares: a 24×24 line drawing in
 * `currentColor`, so each screen can colour it.
 * @param shapes The icon's SVG shapes, drawn on a 24×24 grid.
 * @return The complete SVG.
 */
[[nodiscard]] std::string line_icon(std::string_view shapes);

}  // namespace lancade
