// POST /__test/clock, which moves the test host's virtual clock.
#pragma once

#include <memory>

#include "create-server.hpp"
#include "test-host/virtual-clock.hpp"

namespace lancade {

/**
 * @brief The route `POST /__test/clock`: it moves the virtual clock forward by `advanceMs`, a
 * whole number of milliseconds from zero up, and answers `{"now": <new time>}` once the timers
 * that fell due have run. Anything else is `400 {"error":"invalid_request"}`. It takes no key.
 * @param clock The server's virtual clock.
 * @return The route, for the server's extra routes.
 */
[[nodiscard]] ExtraRoute clock_route(std::shared_ptr<VirtualClock> clock);

}  // namespace lancade
