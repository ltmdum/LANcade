// Where each game's demo video is published.
#pragma once

#include <optional>
#include <string>
#include <string_view>

namespace lancade {

/**
 * @brief The address of a game's demo video, published from `docs/videos`.
 * @param name The video's file name, without `.mp4`.
 * @return The video's address.
 */
[[nodiscard]] std::string demo_video(std::string_view name);

/**
 * @brief The still published beside a demo video, for a tile to show until someone taps to watch.
 * @param url A video's address.
 * @return The still's address, or nullopt for a video that isn't a demo video.
 */
[[nodiscard]] std::optional<std::string> demo_poster(std::string_view url);

/**
 * @brief The same video (or its still) from the server's own copy, for an offline host, where
 * phones can't reach the LANcade website.
 * @param url A video's address, as `demo_video` gives it, or its still's.
 * @return The address of the server's copy, or the address unchanged for any other video.
 */
[[nodiscard]] std::string local_demo_video(std::string_view url);

}  // namespace lancade
