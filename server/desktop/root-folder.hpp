// The desktop program's root folder: the repo, or a download's folder.
#pragma once

#include <filesystem>
#include <optional>

namespace lancade {

/**
 * @brief The root folder: the nearest folder at or above a start that holds
 * `games.config.json`. In the repo that is the repo, from `server/build/<preset>/desktop/`; in
 * a download, the archive's folder.
 * @param start Where to start, such as the program's own folder.
 * @return The folder, or nullopt when there is none.
 */
[[nodiscard]] std::optional<std::filesystem::path> find_root_folder(
    const std::filesystem::path& start);

/**
 * @brief The running program's own path, from the operating system where it can say.
 * @param argv0 The program's first argument, used when the operating system can't say.
 * @return The path, absolute.
 */
[[nodiscard]] std::filesystem::path executable_path(const char* argv0);

}  // namespace lancade
