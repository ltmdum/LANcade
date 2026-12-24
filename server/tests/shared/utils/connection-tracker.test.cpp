// The caps on open event streams.
#include "shared/utils/connection-tracker.hpp"

#include <catch2/catch_test_macros.hpp>
#include <string>

namespace lancade {
namespace {

/**
 * @brief Opens five event streams from each of five devices, 25 in all.
 * @param tracker The tracker.
 */
void fill(ConnectionTracker& tracker) {
  for (int device = 1; device <= 5; ++device) {
    for (int stream = 0; stream < 5; ++stream) {
      tracker.add("10.0.0." + std::to_string(device));
    }
  }
}

TEST_CASE("A device may hold 5 event streams and the server 25, the total checked first") {
  ConnectionTracker tracker;
  for (int stream = 0; stream < 4; ++stream) {
    tracker.add("10.0.0.1");
  }
  CHECK(tracker.can_connect("10.0.0.1") == std::nullopt);
  tracker.add("10.0.0.1");
  CHECK(tracker.can_connect("10.0.0.1") == ConnectionRefusal::too_many_connections);
  CHECK(tracker.can_connect("10.0.0.2") == std::nullopt);

  ConnectionTracker full;
  fill(full);
  CHECK(full.can_connect("10.0.0.6") == ConnectionRefusal::server_busy);
  CHECK(full.can_connect("10.0.0.1") == ConnectionRefusal::server_busy);
}

TEST_CASE("Closing an event stream frees its slot on the device and in the total") {
  ConnectionTracker tracker;
  fill(tracker);

  tracker.remove("10.0.0.1");

  CHECK(tracker.can_connect("10.0.0.1") == std::nullopt);
  CHECK(tracker.can_connect("10.0.0.6") == std::nullopt);
}

TEST_CASE("A device counts the same whether its IPv4 address comes IPv4-mapped or not") {
  ConnectionTracker tracker;
  for (int stream = 0; stream < 3; ++stream) {
    tracker.add("::ffff:10.0.0.1");
  }
  tracker.add("10.0.0.1");
  tracker.add("10.0.0.1");

  CHECK(tracker.can_connect("10.0.0.1") == ConnectionRefusal::too_many_connections);
  CHECK(tracker.can_connect("::ffff:10.0.0.1") == ConnectionRefusal::too_many_connections);
}

}  // namespace
}  // namespace lancade
