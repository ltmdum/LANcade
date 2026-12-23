// What the desktop and test host programs add around lancade::Server: settings from the
// environment and the root folder, the console, and stopping on a signal.
#pragma once

#include <filesystem>
#include <optional>
#include <ostream>
#include <string>
#include <string_view>

#include "create-server.hpp"
#include "server/settings.hpp"

namespace lancade {

/**
 * @brief Reads a setting from the environment.
 * @param name The environment variable's name.
 * @return Its value, or nullopt when it isn't set.
 */
[[nodiscard]] std::optional<std::string> environment_variable(std::string_view name);

/**
 * @brief Fills the path settings left unset (or empty) from the root folder: `STATIC_DIR` is
 * `<root>/frontend/dist`, `WORDS_DATA_DIR` `<root>/data/words`, `DOCS_DIR` `<root>/docs` and
 * `GAMES_CONFIG_PATH` `<root>/games.config.json`.
 * @param settings Where settings are looked up first, such as the environment.
 * @param root The root folder, or nullopt to fill nothing.
 * @return The lookup.
 */
[[nodiscard]] SettingLookup with_root_defaults(SettingLookup settings,
                                               std::optional<std::filesystem::path> root);

/**
 * @brief Prints what the server says, as Node prints it: the three startup lines and info on
 * stdout, warnings and errors on stderr, a line each.
 * @param out Where stdout goes.
 * @param err Where stderr goes.
 * @return The callbacks. They print nothing on stopping: the host program prints the error
 * `run()` returns.
 */
[[nodiscard]] ServerCallbacks console_callbacks(std::ostream& out, std::ostream& err);

/**
 * @brief Runs a server from the environment and the root folder above the program until it
 * stops, on this thread, while a second thread stops it on SIGTERM or SIGINT (Ctrl+C), so the
 * program's `main` returns and a coverage build writes its data.
 * @param argv0 The program's first argument, to find its folder where the operating system
 * can't say.
 * @param options The test host's virtual clock and clock route; the desktop program passes none.
 * @return The exit code: 0 for a requested stop, 1 after printing the error otherwise.
 */
[[nodiscard]] int run_host_program(const char* argv0, ServerOptions options);

}  // namespace lancade
