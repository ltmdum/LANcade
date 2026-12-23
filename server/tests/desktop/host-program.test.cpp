// What the desktop and test host programs add around lancade::Server: settings from the
// environment and the root folder, the console, and stopping on a signal.
#include "desktop/host-program.hpp"

#include <catch2/catch_test_macros.hpp>
#include <filesystem>
#include <functional>
#include <map>
#include <optional>
#include <sstream>
#include <string>
#include <string_view>

#include "server/fake-settings.hpp"
#include "server/listen.hpp"
#include "server/log.hpp"
#include "server/settings.hpp"

#ifndef _WIN32
#include <poll.h>
#include <spawn.h>
#include <sys/wait.h>
#include <unistd.h>

#include <algorithm>
#include <array>
#include <cerrno>
#include <csignal>
#include <vector>
#endif

namespace lancade {
namespace {

using testing::fake_settings;
TEST_CASE("Path settings left unset come from the root folder, and the rest pass through") {
  const std::filesystem::path root = std::filesystem::path("/") / "lancade";
  const auto settings = with_root_defaults(
      fake_settings({{"STATIC_DIR", "/elsewhere"}, {"WORDS_DATA_DIR", ""}, {"PORT", "0"}}), root);

  CHECK(settings("STATIC_DIR") == "/elsewhere");
  CHECK(settings("WORDS_DATA_DIR") == (root / "data" / "words").string());
  CHECK(settings("DOCS_DIR") == (root / "docs").string());
  CHECK(settings("GAMES_CONFIG_PATH") == (root / "games.config.json").string());
  CHECK(settings("PORT") == "0");
  CHECK_FALSE(settings("HOST"));
  CHECK_FALSE(with_root_defaults(fake_settings({}), std::nullopt)("STATIC_DIR"));
}

TEST_CASE("The startup lines and info go to stdout, and warnings and errors to stderr") {
  std::ostringstream out;
  std::ostringstream err;
  const auto callbacks = console_callbacks(out, err);

  callbacks.started(
      {"127.0.0.1", 3000, "http://127.0.0.1:3000/p/PLAYER", "http://127.0.0.1:3000/gm/MASTER"});
  callbacks.log(LogLevel::info, "info");
  callbacks.log(LogLevel::warn, "warn");
  callbacks.log(LogLevel::error, "error");

  CHECK(out.str() ==
        "Listening on http://127.0.0.1:3000\n"
        "Player URL: http://127.0.0.1:3000/p/PLAYER\n"
        "Game Master URL: http://127.0.0.1:3000/gm/MASTER\n"
        "info\n");
  CHECK(err.str() == "warn\nerror\n");
}

#ifndef _WIN32
/**
 * @brief Reads a child's output until it has printed some lines, or a few seconds pass.
 * @param pipe The read end of its stdout.
 * @param lines How many lines.
 * @return What it printed.
 */
std::string read_lines(int pipe, int lines) {
  std::string text;
  std::array<char, 1024> buffer{};
  pollfd ready{pipe, POLLIN, 0};
  constexpr int kWaitMs = 10000;
  while (std::ranges::count(text, '\n') < lines && poll(&ready, 1, kWaitMs) > 0) {
    const auto got = read(pipe, buffer.data(), buffer.size());
    if (got <= 0) {
      break;
    }
    text.append(buffer.data(), static_cast<std::size_t>(got));
  }
  return text;
}

TEST_CASE("The desktop program prints its startup lines, and exits cleanly on SIGTERM") {
  std::array<int, 2> pipe_ends{};
  REQUIRE(pipe(pipe_ends.data()) == 0);
  posix_spawn_file_actions_t actions{};
  posix_spawn_file_actions_init(&actions);
  posix_spawn_file_actions_adddup2(&actions, pipe_ends[1], STDOUT_FILENO);
  posix_spawn_file_actions_addclose(&actions, pipe_ends[0]);
  std::string program = LANCADE_DESKTOP_PROGRAM;
  std::string host = "HOST=127.0.0.1";
  std::string port = "PORT=0";
  std::vector<char*> argv = {program.data(), nullptr};
  std::vector<char*> env = {host.data(), port.data(), nullptr};
  pid_t child = 0;
  REQUIRE(posix_spawn(&child, program.c_str(), &actions, nullptr, argv.data(), env.data()) == 0);
  posix_spawn_file_actions_destroy(&actions);
  close(pipe_ends[1]);

  const std::string printed = read_lines(pipe_ends[0], 3);
  kill(child, SIGTERM);
  int status = 0;
  waitpid(child, &status, 0);
  close(pipe_ends[0]);

  CHECK(printed.starts_with("Listening on http://127.0.0.1:"));
  CHECK(printed.find("\nPlayer URL: http://127.0.0.1:") != std::string::npos);
  CHECK(printed.find("\nGame Master URL: http://127.0.0.1:") != std::string::npos);
  CHECK(WIFEXITED(status));
  CHECK(WEXITSTATUS(status) == 0);
}
#endif

}  // namespace
}  // namespace lancade
