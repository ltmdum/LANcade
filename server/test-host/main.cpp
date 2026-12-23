// lancade-test-server: the server the API suite runs, on a virtual clock that only
// POST /__test/clock moves.
#include <cstddef>
#include <memory>
#include <span>
#include <utility>

#include "create-server.hpp"
#include "desktop/host-program.hpp"
#include "test-host/clock-route.hpp"
#include "test-host/virtual-clock.hpp"

/**
 * @brief Runs the server on the virtual clock until SIGTERM or SIGINT.
 * @param argc How many arguments.
 * @param argv The arguments; only the program's own path is read.
 * @return 0 once stopped, 1 when it couldn't start or stopped on an error.
 */
int main(int argc, char** argv) {
  const auto clock = std::make_shared<lancade::VirtualClock>(lancade::kClockStart);
  lancade::ServerOptions options{.clock = clock, .extra_routes = {lancade::clock_route(clock)}};
  const std::span arguments(argv, static_cast<std::size_t>(argc));
  return lancade::run_host_program(arguments.empty() ? "" : arguments.front(), std::move(options));
}
