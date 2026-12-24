// Where each game's demo video is published.
#pragma once

#include <string>
#include <string_view>

namespace lancade {

/**
 * @brief The address of a game's demo video, published from `docs/videos`.
 * @param name The video's file name, without `.mp4`.
 * @return The video's address.
 */
[[nodiscard]] std::string demo_video(std::string_view name);

}  // namespace lancade
