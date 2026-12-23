// POST /__test/clock, the test host's only extra route.
#include "test-host/clock-route.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <cstdint>
#include <memory>
#include <string>

#include "http/fake-client.hpp"
#include "http/router.hpp"
#include "shared/utils/clock.hpp"
#include "test-host/virtual-clock.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;
using http::testing::FakeClient;
using http::testing::raw_request;
using http::testing::reply;

/**
 * @brief Posts a JSON body to the clock route.
 * @param client The client.
 * @param body The body.
 * @return The answer.
 */
http::testing::Reply move_clock(FakeClient& client, const std::string& body) {
  return reply(client.send(
      raw_request("POST /__test/clock HTTP/1.1", {"Content-Type: application/json"}, body)));
}

/**
 * @brief A router with the clock route on a clock.
 * @param clock The clock.
 * @return The router.
 */
http::Router clock_router(const std::shared_ptr<VirtualClock>& clock) {
  http::Router router;
  const auto route = clock_route(clock);
  router.route(route.method, route.pattern, route.handler);
  return router;
}

TEST_CASE("POST /__test/clock runs the timers that fall due, then answers with the new time") {
  const auto clock = std::make_shared<VirtualClock>(kClockStart);
  const http::Router router = clock_router(clock);
  FakeClient client(router);
  std::int64_t fired_at = 0;
  const Timer timer = clock->set_timeout([&] { fired_at = clock->now(); }, 1000ms);

  const auto answer = move_clock(client, R"({"advanceMs":1500})");

  CHECK(answer.status == 200);
  CHECK(answer.body == R"({"now":)" + std::to_string(kClockStart + 1500) + "}");
  CHECK(fired_at == kClockStart + 1000);
}

TEST_CASE("POST /__test/clock refuses anything but a whole number of milliseconds from zero up") {
  const auto clock = std::make_shared<VirtualClock>(kClockStart);
  const http::Router router = clock_router(clock);
  FakeClient client(router);

  for (const auto* body : {R"({"advanceMs":-1})", R"({"advanceMs":1.5})", R"({"advanceMs":"10"})",
                           R"({"advanceMs":9007199254740992})", R"({})", R"([1])"}) {
    INFO(body);
    const auto answer = move_clock(client, body);
    CHECK(answer.status == 400);
    CHECK(answer.body == R"({"error":"invalid_request"})");
  }
  CHECK(move_clock(client, R"({"advanceMs":2e3})").body ==
        R"({"now":)" + std::to_string(kClockStart + 2000) + "}");
}

}  // namespace
}  // namespace lancade
