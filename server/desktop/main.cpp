// lancade-server: the LANcade server on the real clock, for hosting from a computer.
#include <cstddef>
#include <span>

#include "desktop/host-program.hpp"

/**
 * @brief Runs the server until SIGTERM or SIGINT.
 * @param argc How many arguments.
 * @param argv The arguments; only the program's own path is read.
 * @return 0 once stopped, 1 when it couldn't start or stopped on an error.
 */
int main(int argc, char** argv) {
  const std::span arguments(argv, static_cast<std::size_t>(argc));
  return lancade::run_host_program(arguments.empty() ? "" : arguments.front(), {});
}
