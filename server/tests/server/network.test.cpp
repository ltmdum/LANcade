// The network interfaces, and the warning about a large subnet.
#include "server/network.hpp"

#include <algorithm>
#include <catch2/catch_test_macros.hpp>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "server/log.hpp"
#include "shared/utils/lan-addresses.hpp"

namespace lancade {
namespace {

TEST_CASE("The interface list holds loopback, marked internal") {
  const auto interfaces = list_network_interfaces();

  CHECK(std::ranges::any_of(interfaces, [](const NetworkInterface& interface) {
    return std::ranges::any_of(interface.addresses, [](const InterfaceAddress& entry) {
      return entry.address == "127.0.0.1" && entry.ipv4 && entry.internal;
    });
  }));
}

TEST_CASE("A private interface on a network larger than /22 gets a warning, others don't") {
  const NetworkInterfaces interfaces = {
      {"eth0", {{"10.20.0.5", "255.255.0.0", true, false}}},
      {"wlan0", {{"192.168.1.20", "255.255.252.0", true, false}}},
      {"wwan0", {{"203.0.113.5", "255.0.0.0", true, false}}},
      {"lo", {{"127.0.0.1", "255.0.0.0", true, true}}},
  };
  std::vector<std::pair<LogLevel, std::string>> logged;

  warn_if_untrusted_network(interfaces, [&logged](LogLevel level, std::string_view message) {
    logged.emplace_back(level, message);
  });

  CHECK(logged ==
        std::vector<std::pair<LogLevel, std::string>>{
            {LogLevel::warn, "WARNING: Interface eth0 (10.20.0.5/16) is on a large subnet."},
            {LogLevel::warn,
             "This may indicate a public or shared network. Ensure you trust all "
             "devices on this network."}});
}

}  // namespace
}  // namespace lancade
