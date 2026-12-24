// Which games the config file enables: games.config.json, or the file GAMES_CONFIG_PATH names.
#pragma once

#include <string>
#include <string_view>
#include <vector>

#include "http/file-source.hpp"
#include "plugins/registry.hpp"
#include "plugins/types.hpp"
#include "server/log.hpp"

namespace lancade {

/**
 * @brief Reads a config's game ids, checking it as Node does: an object with a `games` array,
 * each entry an object with a text `id`. An entry's `displayName` is accepted and ignored.
 * @param text The config's text.
 * @return The ids, in the config's order.
 * @throws std::runtime_error Saying what is wrong, in Node's words.
 */
[[nodiscard]] std::vector<std::string> parse_games_config(std::string_view text);

/**
 * @brief Reads the config `GAMES_CONFIG_PATH` names. When it names no file, a warning is logged
 * and the built-in copy of the repo's games.config.json is used, as it is when it isn't set.
 * @param files Where files are read.
 * @param path `GAMES_CONFIG_PATH`; empty when it isn't set.
 * @param log Where the warning goes.
 * @return The config's game ids.
 * @throws std::runtime_error When the config is bad or can't be read.
 */
[[nodiscard]] std::vector<std::string> load_games_config(const http::FileSource& files,
                                                         const std::string& path, const Log& log);

/**
 * @brief Builds a server's registry from the games it is built with and the config's ids.
 * @param games The games, in the game list's order. They must outlive the registry.
 * @param ids The config's game ids.
 * @return The registry.
 * @throws std::runtime_error When the config names a game there isn't, listing the games
 * there are, or names none.
 */
[[nodiscard]] GameRegistry initialize_games(const std::vector<GameDefinition>& games,
                                            const std::vector<std::string>& ids);

}  // namespace lancade
