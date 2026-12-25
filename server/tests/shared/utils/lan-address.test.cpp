// Which addresses count as the local network.
#include "shared/utils/lan-address.hpp"

#include <catch2/catch_test_macros.hpp>

namespace lancade {
namespace {

TEST_CASE("Private IPv4 ranges, loopback and private IPv6 addresses are on the LAN") {
  for (const auto* address :
       {"10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.0.10", "127.0.0.1", "::1",
        "::ffff:192.168.1.5", "fd12:3456::1", "fe80::1"}) {
    INFO(address);
    CHECK(is_lan_address(address));
  }
}

TEST_CASE("192.0.2.0/24, the documentation range a beacon hotspot uses, is on the LAN") {
  CHECK(is_lan_address("192.0.2.1"));
  CHECK(is_lan_address("::ffff:192.0.2.254"));
  CHECK(!is_lan_address("192.0.3.1"));
  CHECK(!is_lan_address("192.1.2.1"));
}

TEST_CASE("Public, carrier-grade NAT, unspecified and empty addresses are not on the LAN") {
  for (const auto* address :
       {"", "8.8.8.8", "172.15.0.1", "172.32.0.1", "100.64.0.1", "0.0.0.0", "::"}) {
    INFO(address);
    CHECK(!is_lan_address(address));
  }
}

}  // namespace
}  // namespace lancade
