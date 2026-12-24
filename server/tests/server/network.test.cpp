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

#if __has_include(<ifaddrs.h>)
#include <arpa/inet.h>
#include <ifaddrs.h>
#include <net/if.h>
#include <netinet/in.h>
#include <sys/socket.h>

#include <deque>
#endif

namespace lancade {
namespace {

#if __has_include(<ifaddrs.h>)
/// A `getifaddrs` list in memory. Entries live in a deque, so the pointers between them stay put.
class FakeInterfaceList {
 public:
  /**
   * @brief Adds an entry to the end of the list.
   * @param name The interface's name.
   * @param flags Its flags, such as `IFF_UP | IFF_RUNNING`.
   * @param address Its address: IPv4, IPv6, `link` for a link-layer one, or empty for none.
   * @param netmask Its netmask, or empty for none.
   */
  void add(std::string name, unsigned flags, std::string_view address, std::string_view netmask) {
    auto& entry = entries_.emplace_back();
    entry.name = std::move(name);
    entry.node.ifa_name = entry.name.data();
    entry.node.ifa_flags = flags;
    entry.node.ifa_addr = socket_address(address, entry.address);
    entry.node.ifa_netmask = socket_address(netmask, entry.netmask);
    if (entries_.size() > 1) {
      entries_[entries_.size() - 2].node.ifa_next = &entry.node;
    }
  }

  /**
   * @brief The list, as `getifaddrs` hands it over.
   * @return Its first entry.
   */
  [[nodiscard]] const ifaddrs* list() const { return &entries_.front().node; }

 private:
  /// One entry, with the storage its pointers point to.
  struct Entry {
    ifaddrs node{};
    std::string name;
    sockaddr_storage address{};
    sockaddr_storage netmask{};
  };

  /**
   * @brief Writes an address into socket-address storage.
   * @param text An IPv4 or IPv6 address, `link` for a link-layer one, or empty for none.
   * @param storage Where it goes.
   * @return The socket address, or null for none.
   */
  static sockaddr* socket_address(std::string_view text, sockaddr_storage& storage) {
    if (text.empty()) {
      return nullptr;
    }
    const std::string address(text);
    // NOLINTBEGIN(cppcoreguidelines-pro-type-reinterpret-cast): the C API's sockaddr family.
    if (address.find(':') != std::string::npos) {
      auto* ipv6 = reinterpret_cast<sockaddr_in6*>(&storage);
      ipv6->sin6_family = AF_INET6;
      CHECK(inet_pton(AF_INET6, address.c_str(), &ipv6->sin6_addr) == 1);
    } else if (address != "link") {
      auto* ipv4 = reinterpret_cast<sockaddr_in*>(&storage);
      ipv4->sin_family = AF_INET;
      CHECK(inet_pton(AF_INET, address.c_str(), &ipv4->sin_addr) == 1);
    }
    return reinterpret_cast<sockaddr*>(&storage);
    // NOLINTEND(cppcoreguidelines-pro-type-reinterpret-cast)
  }

  std::deque<Entry> entries_;
};

TEST_CASE("Only interfaces that are up and running are listed, each with its IP addresses") {
  constexpr unsigned kRunning = IFF_UP | IFF_RUNNING;
  FakeInterfaceList fake;
  fake.add("lo", kRunning | IFF_LOOPBACK, "127.0.0.1", "255.0.0.0");
  fake.add("eth0", kRunning, "link", "");
  fake.add("eth0", kRunning, "192.168.1.20", "255.255.255.0");
  fake.add("tun0", kRunning, "", "");
  fake.add("docker0", IFF_UP, "172.17.0.1", "255.255.0.0");
  fake.add("eth0", kRunning, "fe80::1", "ffff:ffff:ffff:ffff::");
  fake.add("ppp0", kRunning, "10.64.0.2", "");

  CHECK(interfaces_from(fake.list()) ==
        NetworkInterfaces{{"lo", {{"127.0.0.1", "255.0.0.0", true, true}}},
                          {"eth0",
                           {{"192.168.1.20", "255.255.255.0", true, false},
                            {"fe80::1", "ffff:ffff:ffff:ffff::", false, false}}},
                          {"ppp0", {{"10.64.0.2", "", true, false}}}});
}
#endif

TEST_CASE("The interface list holds loopback, marked internal") {
  const auto interfaces = list_network_interfaces();

  CHECK(std::ranges::any_of(interfaces, [](const NetworkInterface& interface) {
    return std::ranges::any_of(interface.addresses, [](const InterfaceAddress& entry) {
      return entry.address == "127.0.0.1" && entry.ipv4 && entry.internal;
    });
  }));
}

TEST_CASE("Netmasks are written from prefix lengths as Node writes them") {
  CHECK(netmask_from_prefix(true, 22) == "255.255.252.0");
  CHECK(netmask_from_prefix(true, 0) == "0.0.0.0");
  CHECK(netmask_from_prefix(true, 255) == "255.255.255.255");
  CHECK(netmask_from_prefix(false, 64) == "ffff:ffff:ffff:ffff::");
}

TEST_CASE("A private interface on a network larger than /22 gets a warning, others don't") {
  const NetworkInterfaces interfaces = {
      {"eth0", {{"10.20.0.5", "255.255.0.0", true, false}}},
      {"wlan0", {{"192.168.1.20", "255.255.252.0", true, false}}},
      {"wwan0", {{"203.0.113.5", "255.0.0.0", true, false}}},
      {"ppp0",
       {{"10.64.0.2", "", true, false}, {"fe80::2", "ffff:ffff:ffff:ffff::", false, false}}},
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
