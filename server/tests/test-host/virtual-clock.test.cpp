// The test host's virtual clock, which moves only when told.
#include "test-host/virtual-clock.hpp"

#include <asio/io_context.hpp>
#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <cstdint>
#include <string>
#include <utility>
#include <vector>

#include "shared/utils/clock.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;

TEST_CASE("The virtual clock fires due timers in deadline order, with the clock at each deadline") {
  VirtualClock clock(kClockStart);
  std::vector<std::pair<std::string, std::int64_t>> fired;
  Timer set_by_early;
  const Timer late = clock.set_timeout([&] { fired.emplace_back("late", clock.now()); }, 300ms);
  const Timer early = clock.set_timeout(
      [&] {
        fired.emplace_back("early", clock.now());
        set_by_early =
            clock.set_timeout([&] { fired.emplace_back("set by early", clock.now()); }, 50ms);
      },
      100ms);
  const Timer not_due =
      clock.set_timeout([&] { fired.emplace_back("not due", clock.now()); }, 500ms);

  clock.advance(400ms);

  CHECK(fired ==
        std::vector<std::pair<std::string, std::int64_t>>{{"early", kClockStart + 100},
                                                          {"set by early", kClockStart + 150},
                                                          {"late", kClockStart + 300}});
  CHECK(clock.now() == kClockStart + 400);
}

TEST_CASE(
    "The virtual clock repeats intervals until cancelled, and never fires a cancelled timeout") {
  VirtualClock clock(kClockStart);
  std::vector<std::int64_t> ticks;
  Timer interval = clock.set_interval([&] { ticks.push_back(clock.now() - kClockStart); }, 1000ms);
  clock.set_timeout([&] { ticks.push_back(-1); }, 500ms).cancel();

  clock.advance(3500ms);
  interval.cancel();
  clock.advance(5000ms);

  CHECK(ticks == std::vector<std::int64_t>{1000, 2000, 3000});
}

TEST_CASE("The virtual clock finishes each timer's follow-up work before running the next timer") {
  VirtualClock clock(kClockStart);
  std::vector<std::string> order;
  const Timer first = clock.set_timeout(
      [&] { clock.defer([&] { order.emplace_back("first follow-up"); }); }, 100ms);
  const Timer second = clock.set_timeout([&] { order.emplace_back("second"); }, 200ms);

  clock.advance(200ms);

  CHECK(order == std::vector<std::string>{"first follow-up", "second"});
}

TEST_CASE("Follow-up work deferred between advances runs on the server's event loop") {
  asio::io_context io;
  VirtualClock clock(kClockStart);
  clock.use_event_loop(io);
  bool ran = false;

  clock.defer([&] { ran = true; });
  const bool ran_at_once = ran;
  io.run();

  CHECK_FALSE(ran_at_once);
  CHECK(ran);
}

}  // namespace
}  // namespace lancade
