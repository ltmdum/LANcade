// Which local addresses the server may listen on, best first.
#include "shared/utils/lan-addresses.hpp"

#include <catch2/catch_test_macros.hpp>
#include <initializer_list>
#include <string>
#include <utility>
#include <vector>

namespace lancade {
namespace {

using Addresses = std::vector<std::string>;

/**
 * @brief An interface list, as the operating system gives it, from interface names and IPv4
 * addresses on /24 networks.
 * @param table Each interface's name and address, in order.
 * @return The list.
 */
NetworkInterfaces interfaces(std::initializer_list<std::pair<std::string, std::string>> table) {
  NetworkInterfaces list;
  for (const auto& [name, address] : table) {
    list.push_back({name, {{address, "255.255.255.0", true, false}}});
  }
  return list;
}

TEST_CASE("An iPhone's hotspot comes first, and its 10.x mobile-data address never") {
  CHECK(
      choose_lan_addresses(interfaces({{"pdp_ip0", "10.120.4.7"}, {"bridge100", "172.20.10.1"}})) ==
      Addresses{"172.20.10.1"});
}

TEST_CASE("An Android phone's hotspot comes first, and its mobile data never") {
  CHECK(choose_lan_addresses(interfaces({{"rmnet_data0", "10.66.1.9"}, {"ap0", "192.168.43.1"}})) ==
        Addresses{"192.168.43.1"});
  CHECK(choose_lan_addresses(interfaces({{"ccmni1", "10.12.0.4"},
                                         {"apcli0", "192.168.8.2"},
                                         {"swlan0", "192.168.200.1"},
                                         {"wlan0", "192.168.1.20"}})) ==
        Addresses{"192.168.200.1", "192.168.1.20", "192.168.8.2"});
}

TEST_CASE("Mobile data and VPN addresses are never listened on, even with nothing else") {
  CHECK(choose_lan_addresses(interfaces({{"pdp_ip0", "10.1.1.1"},
                                         {"rmnet_data2", "10.2.2.2"},
                                         {"ccmni0", "10.3.3.3"},
                                         {"wwan0", "10.4.4.4"},
                                         {"ppp0", "10.5.5.5"},
                                         {"utun3", "10.6.6.6"},
                                         {"ipsec0", "10.7.7.7"},
                                         {"tun0", "10.8.0.2"},
                                         {"wg0", "10.9.9.9"},
                                         {"tailscale0", "10.10.10.10"},
                                         {"zt5u4y6k", "10.147.17.3"}}))
            .empty());
}

TEST_CASE("A laptop's Wi-Fi comes before its Ethernet, then a container network, never its VPN") {
  CHECK(choose_lan_addresses(interfaces({{"docker0", "172.17.0.1"},
                                         {"tun0", "10.8.0.5"},
                                         {"enp3s0", "192.168.0.50"},
                                         {"wlp2s0", "192.168.0.201"}})) ==
        Addresses{"192.168.0.201", "192.168.0.50", "172.17.0.1"});
}

TEST_CASE("A Mac's Wi-Fi comes before its Ethernet, 192.168 before 10.x, each address once") {
  CHECK(choose_lan_addresses(interfaces({{"ens33", "10.0.2.15"},
                                         {"en1", "10.0.0.20"},
                                         {"en0", "10.0.0.21"},
                                         {"eth1", "192.168.5.9"},
                                         {"bridge0", "192.168.5.9"}})) ==
        Addresses{"192.168.5.9", "10.0.0.21", "10.0.0.20", "10.0.2.15"});
}

TEST_CASE("Loopback, IPv6 and public addresses are left out") {
  auto table = interfaces({{"wlan0", "203.0.113.5"}, {"eth0", "192.168.1.4"}});
  table.push_back({"lo", {{"127.0.0.1", "255.0.0.0", true, true}}});
  table[1].addresses.push_back({"fe80::1", "ffff:ffff:ffff:ffff::", false, false});

  CHECK(choose_lan_addresses(table) == Addresses{"192.168.1.4"});
}

}  // namespace
}  // namespace lancade
