#include "desktop/host-program.hpp"

#include <asio/io_context.hpp>
#include <asio/signal_set.hpp>
#include <csignal>
#include <cstdlib>
#include <filesystem>
#include <iostream>
#include <optional>
#include <ostream>
#include <string>
#include <string_view>
#include <system_error>
#include <thread>
#include <utility>

#include "create-server.hpp"
#include "desktop/root-folder.hpp"
#include "server/listen.hpp"
#include "server/log.hpp"
#include "server/settings.hpp"

namespace lancade {
namespace {

/**
 * @brief Where under the root folder a path setting points when it isn't set.
 * @param name The setting's name.
 * @return The path below the root, or nullopt for a setting that isn't a path.
 */
std::optional<std::filesystem::path> root_default(std::string_view name) {
  if (name == "STATIC_DIR") {
    return std::filesystem::path("frontend") / "dist";
  }
  if (name == "WORDS_DATA_DIR") {
    return std::filesystem::path("data") / "words";
  }
  if (name == "DOCS_DIR") {
    return "docs";
  }
  if (name == "GAMES_CONFIG_PATH") {
    return "games.config.json";
  }
  return std::nullopt;
}

}  // namespace

std::optional<std::string> environment_variable(std::string_view name) {
  // Read before any thread starts, and nothing here writes the environment.
  // NOLINTNEXTLINE(concurrency-mt-unsafe)
  const char* value = std::getenv(std::string(name).c_str());
  return value == nullptr ? std::nullopt : std::optional<std::string>(value);
}

SettingLookup with_root_defaults(SettingLookup settings,
                                 std::optional<std::filesystem::path> root) {
  return [settings = std::move(settings),
          root = std::move(root)](std::string_view name) -> std::optional<std::string> {
    auto value = settings(name);
    if ((value && !value->empty()) || !root) {
      return value;
    }
    if (const auto below = root_default(name)) {
      // UTF-8, as the file module reads paths; string() is the ANSI code page on Windows.
      const auto path = (*root / *below).u8string();
      return std::string(path.begin(), path.end());
    }
    return value;
  };
}

ServerCallbacks console_callbacks(std::ostream& out, std::ostream& err) {
  return {
      .started =
          [&out](const InviteLinks& links) {
            out << "Listening on http://" << links.address << ":" << links.port << "\n"
                << "Player URL: " << links.player_url << "\n"
                << "Game Master URL: " << links.game_master_url << "\n"
                << std::flush;
          },
      .log =
          [&out, &err](LogLevel level, std::string_view message) {
            (level == LogLevel::info ? out : err) << message << "\n" << std::flush;
          },
      .stopped = {},
  };
}

int run_host_program(const char* argv0, ServerOptions options) {
  const auto root = find_root_folder(executable_path(argv0).parent_path());
  Server server(with_root_defaults(environment_variable, root),
                console_callbacks(std::cout, std::cerr), std::move(options));
  asio::io_context signals_io;
  // On Windows, Ctrl+C reaches it as SIGINT through the C runtime, and SIGTERM never comes.
  asio::signal_set signals(signals_io, SIGINT, SIGTERM);
  signals.async_wait([&server](std::error_code error, int /*signal*/) {
    if (!error) {
      server.stop();
    }
  });
  std::thread waiter([&signals_io] { signals_io.run(); });
  const std::string error = server.run();
  signals_io.stop();
  waiter.join();
  if (!error.empty()) {
    std::cerr << error << "\n" << std::flush;
    return EXIT_FAILURE;
  }
  return EXIT_SUCCESS;
}

}  // namespace lancade
