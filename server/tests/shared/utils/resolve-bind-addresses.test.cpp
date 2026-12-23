// Which address the server listens on.
#include "shared/utils/resolve-bind-addresses.hpp"

#include <catch2/catch_test_macros.hpp>
#include <catch2/matchers/catch_matchers_exception.hpp>
#include <catch2/matchers/catch_matchers_string.hpp>
#include <optional>
#include <stdexcept>
#include <string>

namespace lancade {
namespace {

using Catch::Matchers::ContainsSubstring;
using Catch::Matchers::StartsWith;

TEST_CASE("Without HOST, the server listens on the first LAN address") {
  CHECK(resolve_bind_address(std::nullopt, {"192.168.1.10", "10.0.0.5"}) == "192.168.1.10");
}

TEST_CASE("Without HOST or a LAN address, the server refuses to start and says how to fix it") {
  CHECK_THROWS_MATCHES(
      resolve_bind_address(std::nullopt, {}), std::runtime_error,
      Catch::Matchers::MessageMatches(StartsWith(std::string(kNoLanNetwork) + ":") &&
                                      ContainsSubstring("Connect to Wi-Fi or turn on a hotspot")));
}

TEST_CASE("A private or loopback HOST is listened on, even with no LAN address found") {
  for (const auto* host : {"192.168.1.5", "10.0.0.5", "172.20.10.1", "127.0.0.1"}) {
    INFO(host);
    CHECK(resolve_bind_address(host, {"192.168.1.1"}) == host);
  }
  CHECK(resolve_bind_address("127.0.0.1", {}) == "127.0.0.1");
}

TEST_CASE("A HOST that is every network, public, carrier-grade NAT or a hostname is refused") {
  for (const auto* host :
       {"0.0.0.0", "::", "8.8.8.8", "100.64.0.1", "localhost", "fdevil.example"}) {
    INFO(host);
    CHECK_THROWS_MATCHES(resolve_bind_address(host, {"192.168.1.1"}), std::runtime_error,
                         Catch::Matchers::MessageMatches(StartsWith("HOST must be")));
  }
}

}  // namespace
}  // namespace lancade
