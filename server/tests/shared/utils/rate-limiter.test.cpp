// Refusing a device that keeps failing the key check, by its address.
#include "shared/utils/rate-limiter.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>

#include "test-host/virtual-clock.hpp"

namespace lancade {
namespace {

using std::chrono::minutes;
using std::chrono::seconds;

TEST_CASE("The rate limiter counts each device's failed keys apart") {
  const VirtualClock clock(kClockStart);
  RateLimiter limiter(2, minutes(1), clock);

  limiter.record_failure("1.1.1.1");
  limiter.record_failure("1.1.1.1");
  limiter.record_failure("2.2.2.2");

  CHECK(limiter.blocked_for("1.1.1.1") == seconds(60));
  CHECK(limiter.blocked_for("2.2.2.2") == seconds(0));
}

TEST_CASE("The rate limiter counts an IPv4-mapped IPv6 address as its IPv4 address") {
  const VirtualClock clock(kClockStart);
  RateLimiter limiter(2, minutes(1), clock);

  limiter.record_failure("::ffff:10.0.0.1");
  limiter.record_failure("10.0.0.1");

  CHECK(limiter.blocked_for("::ffff:10.0.0.1") == seconds(60));
  CHECK(limiter.blocked_for("10.0.0.1") == seconds(60));
}

}  // namespace
}  // namespace lancade
