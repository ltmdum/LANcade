// The real clock: wall time, and timers on the server's event loop.
#include "shared/utils/clock.hpp"

#include <asio/io_context.hpp>
#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <cstdint>
#include <string>
#include <vector>

namespace lancade {
namespace {

using namespace std::chrono_literals;

/**
 * @brief The wall time, as `Date.now()` gives it.
 * @return Milliseconds since the Unix epoch.
 */
std::int64_t wall_time() {
  return std::chrono::duration_cast<std::chrono::milliseconds>(
             std::chrono::system_clock::now().time_since_epoch())
      .count();
}

TEST_CASE("The real clock reads the wall time") {
  asio::io_context io;
  const RealClock clock(io);

  const std::int64_t before = wall_time();
  const std::int64_t now = clock.now();

  CHECK(now >= before);
  CHECK(now <= wall_time());
}

TEST_CASE("The real clock runs a timeout once and repeats an interval until it is cancelled") {
  asio::io_context io;
  RealClock clock(io);
  std::vector<char> fired;
  Timer interval;
  const Timer timeout = clock.set_timeout([&fired] { fired.push_back('t'); }, 1ms);
  interval = clock.set_interval(
      [&fired, &interval] {
        fired.push_back('i');
        if (fired.size() == 4) {
          interval.cancel();
        }
      },
      2ms);
  Timer cancelled = clock.set_timeout([&fired] { fired.push_back('x'); }, 1ms);
  {
    const Timer dropped = clock.set_timeout([&fired] { fired.push_back('d'); }, 1ms);
  }
  cancelled.cancel();

  io.run();

  CHECK(fired == std::vector<char>{'t', 'i', 'i', 'i'});
}

TEST_CASE(
    "Stopping the real clock cancels its timers and follow-up work, so the event loop can end") {
  asio::io_context io;
  RealClock clock(io);
  bool fired = false;
  const Timer interval = clock.set_interval([&fired] { fired = true; }, 1h);
  const Timer timeout = clock.set_timeout([&fired] { fired = true; }, 1h);

  clock.stop();
  clock.defer([&fired] { fired = true; });
  io.run();

  CHECK_FALSE(fired);
}

TEST_CASE("The real clock runs follow-up work once the callback that deferred it returns") {
  asio::io_context io;
  RealClock clock(io);
  std::vector<std::string> order;
  const Timer timeout = clock.set_timeout(
      [&] {
        clock.defer([&] { order.emplace_back("follow-up"); });
        order.emplace_back("callback");
      },
      1ms);

  io.run();

  CHECK(order == std::vector<std::string>{"callback", "follow-up"});
}

}  // namespace
}  // namespace lancade
