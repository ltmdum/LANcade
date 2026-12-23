#include "server/network.hpp"

#include <algorithm>
#include <bit>
#include <charconv>
#include <cstddef>
#include <memory>
#include <string>
#include <string_view>
#include <utility>

#include "server/log.hpp"
#include "shared/utils/lan-addresses.hpp"
#include "shared/utils/private-ip.hpp"

#if __has_include(<ifaddrs.h>)
#include <arpa/inet.h>
#include <ifaddrs.h>
#include <net/if.h>
#include <netinet/in.h>
#include <sys/socket.h>

#include <array>
#include <optional>
#endif

namespace lancade {
namespace {

/// The smallest prefix length that isn't warned about: /22, about 1022 hosts.
constexpr int kLargestTrustedPrefix = 22;

/**
 * @brief Counts the 1-bits in a dotted-decimal netmask, as Node's `netmaskToCidr` does.
 * @param netmask The netmask, such as `255.255.255.0`.
 * @return Its prefix length, such as 24; 0 unless it has four parts.
 */
int netmask_to_cidr(std::string_view netmask) {
  if (std::ranges::count(netmask, '.') != 3) {
    return 0;
  }
  int bits = 0;
  while (true) {
    const std::size_t dot = netmask.find('.');
    unsigned octet = 0;
    const auto part = netmask.substr(0, dot);
    (void)std::from_chars(std::to_address(part.begin()), std::to_address(part.end()), octet);
    bits += std::popcount(octet);
    if (dot == std::string_view::npos) {
      return bits;
    }
    netmask.remove_prefix(dot + 1);
  }
}

#if __has_include(<ifaddrs.h>)
/**
 * @brief Writes a socket address as text.
 * @param address The address, IPv4 or IPv6.
 * @return The text, or nullopt for another family.
 */
std::optional<std::string> address_text(const sockaddr* address) {
  std::array<char, INET6_ADDRSTRLEN> text{};
  const void* bytes = nullptr;
  if (address->sa_family == AF_INET) {
    // NOLINTNEXTLINE(cppcoreguidelines-pro-type-reinterpret-cast): the C API's sockaddr family.
    bytes = &reinterpret_cast<const sockaddr_in*>(address)->sin_addr;
  } else if (address->sa_family == AF_INET6) {
    // NOLINTNEXTLINE(cppcoreguidelines-pro-type-reinterpret-cast): the C API's sockaddr family.
    bytes = &reinterpret_cast<const sockaddr_in6*>(address)->sin6_addr;
  } else {
    return std::nullopt;
  }
  if (inet_ntop(address->sa_family, bytes, text.data(), text.size()) == nullptr) {
    return std::nullopt;
  }
  return std::string(text.data());
}

/**
 * @brief Adds an interface's address to the list, under its interface's name, keeping the
 * interfaces in the order they first appear.
 * @param interfaces The list.
 * @param name The interface's name.
 * @param entry The address.
 */
void add_address(NetworkInterfaces& interfaces, const std::string& name, InterfaceAddress entry) {
  auto found = std::ranges::find(interfaces, name, &NetworkInterface::name);
  if (found == interfaces.end()) {
    found = interfaces.insert(interfaces.end(), NetworkInterface{name, {}});
  }
  found->addresses.push_back(std::move(entry));
}
#endif

}  // namespace

#if __has_include(<ifaddrs.h>)
NetworkInterfaces interfaces_from(const ifaddrs* list) {
  NetworkInterfaces interfaces;
  for (const ifaddrs* entry = list; entry != nullptr; entry = entry->ifa_next) {
    // As libuv: only interfaces that are up and running, and only their IP addresses.
    const unsigned running = IFF_UP | IFF_RUNNING;
    if (entry->ifa_addr == nullptr || (entry->ifa_flags & running) != running) {
      continue;
    }
    const auto address = address_text(entry->ifa_addr);
    if (!address) {
      continue;
    }
    const auto netmask =
        entry->ifa_netmask != nullptr ? address_text(entry->ifa_netmask) : std::nullopt;
    add_address(interfaces, entry->ifa_name,
                {*address, netmask.value_or(""), entry->ifa_addr->sa_family == AF_INET,
                 (entry->ifa_flags & IFF_LOOPBACK) != 0});
  }
  return interfaces;
}
#endif

// Only the live machine reaches this; interfaces_from is what its tests check.
NetworkInterfaces list_network_interfaces() {
#if __has_include(<ifaddrs.h>)
  ifaddrs* list = nullptr;
  if (getifaddrs(&list) != 0) {
    return {};
  }
  const std::unique_ptr<ifaddrs, decltype(&freeifaddrs)> owned(list, &freeifaddrs);
  return interfaces_from(list);
#else
  return {};
#endif
}

void warn_if_untrusted_network(const NetworkInterfaces& interfaces, const Log& log) {
  for (const auto& interface : interfaces) {
    for (const auto& entry : interface.addresses) {
      if (!entry.ipv4 || entry.internal || !is_private_ip(entry.address)) {
        continue;
      }
      const int cidr = netmask_to_cidr(entry.netmask);
      if (cidr > 0 && cidr < kLargestTrustedPrefix) {
        log(LogLevel::warn, "WARNING: Interface " + interface.name + " (" + entry.address + "/" +
                                std::to_string(cidr) + ") is on a large subnet.");
        log(LogLevel::warn,
            "This may indicate a public or shared network. Ensure you trust all devices on this "
            "network.");
      }
    }
  }
}

}  // namespace lancade
