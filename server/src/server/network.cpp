#include "server/network.hpp"

#include <algorithm>
#include <asio/ip/address_v4.hpp>
#include <asio/ip/address_v6.hpp>
#include <bit>
#include <cstddef>
#include <memory>
#include <string>
#include <string_view>
#include <utility>

#include "server/log.hpp"
#include "shared/utils/lan-addresses.hpp"
#include "shared/utils/private-ip.hpp"

#if defined(_WIN32)
// clang-format off: iphlpapi.h needs winsock2.h first.
#include <winsock2.h>
#include <ws2tcpip.h>
#include <iphlpapi.h>
// clang-format on

#include <vector>
#elif __has_include(<ifaddrs.h>)
#include <arpa/inet.h>
#include <ifaddrs.h>
#include <net/if.h>
#include <netinet/in.h>
#include <sys/socket.h>
#endif

#if defined(_WIN32) || __has_include(<ifaddrs.h>)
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
  const auto octets = dotted_quad(netmask);
  if (!octets) {
    return 0;
  }
  int bits = 0;
  for (const auto octet : *octets) {
    // As JavaScript's `>>> 0`: a part that isn't a number counts as 0.
    bits += std::popcount(static_cast<unsigned>(octet.value_or(0)));
  }
  return bits;
}

/**
 * @brief The netmask of a prefix length, for one family of addresses.
 * @tparam Address `asio::ip::address_v4` or `asio::ip::address_v6`.
 * @param prefix_length How many leading bits are set; more than the address has sets them all.
 * @return The netmask, as text.
 */
template <typename Address>
std::string netmask_text(unsigned prefix_length) {
  typename Address::bytes_type bytes{};
  const auto bits = std::min<std::size_t>(prefix_length, bytes.size() * 8);
  for (std::size_t bit = 0; bit < bits; ++bit) {
    bytes.at(bit / 8) |= static_cast<unsigned char>(0x80U >> (bit % 8));
  }
  return Address(bytes).to_string();
}

#if defined(_WIN32) || __has_include(<ifaddrs.h>)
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

#if defined(_WIN32)
/**
 * @brief Writes UTF-16 text, such as an interface's friendly name, as UTF-8.
 * @param text The text, ending in a null.
 * @return It, as UTF-8; empty when it can't be converted.
 */
std::string utf8(const wchar_t* text) {
  const std::wstring_view wide(text);
  const auto length = static_cast<int>(wide.size());
  const int size =
      WideCharToMultiByte(CP_UTF8, 0, wide.data(), length, nullptr, 0, nullptr, nullptr);
  std::string out(static_cast<std::size_t>(std::max(size, 0)), '\0');
  WideCharToMultiByte(CP_UTF8, 0, wide.data(), length, out.data(), size, nullptr, nullptr);
  return out;
}

/**
 * @brief The interfaces of a `GetAdaptersAddresses` list that are up, with their IPv4 and IPv6
 * addresses, as libuv picks them for Node on Windows: named by their friendly names, each
 * address's netmask built from its prefix length.
 * @param list The list's first adapter, or null.
 * @return The interfaces, in the order they first appear.
 */
NetworkInterfaces interfaces_from_adapters(const IP_ADAPTER_ADDRESSES* list) {
  NetworkInterfaces interfaces;
  for (const auto* adapter = list; adapter != nullptr; adapter = adapter->Next) {
    if (adapter->OperStatus != IfOperStatusUp) {
      continue;
    }
    const std::string name = utf8(adapter->FriendlyName);
    for (const auto* unicast = adapter->FirstUnicastAddress; unicast != nullptr;
         unicast = unicast->Next) {
      const sockaddr* socket_address = unicast->Address.lpSockaddr;
      const auto address = address_text(socket_address);
      if (!address) {
        continue;
      }
      const bool ipv4 = socket_address->sa_family == AF_INET;
      add_address(interfaces, name,
                  {*address, netmask_from_prefix(ipv4, unicast->OnLinkPrefixLength), ipv4,
                   adapter->IfType == IF_TYPE_SOFTWARE_LOOPBACK});
    }
  }
  return interfaces;
}
#endif

}  // namespace

#if !defined(_WIN32) && __has_include(<ifaddrs.h>)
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
#if defined(_WIN32)
  // Microsoft's suggested first size. A list that grew since is asked for again, at its new size.
  ULONG size = 15UL * 1024;
  for (int attempt = 0; attempt < 3; ++attempt) {
    std::vector<IP_ADAPTER_ADDRESSES> buffer(size / sizeof(IP_ADAPTER_ADDRESSES) + 1);
    size = static_cast<ULONG>(buffer.size() * sizeof(IP_ADAPTER_ADDRESSES));
    const ULONG result = GetAdaptersAddresses(
        AF_UNSPEC, GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST | GAA_FLAG_SKIP_DNS_SERVER,
        nullptr, buffer.data(), &size);
    if (result == ERROR_SUCCESS) {
      return interfaces_from_adapters(buffer.data());
    }
    if (result != ERROR_BUFFER_OVERFLOW) {
      return {};
    }
  }
  return {};
#elif __has_include(<ifaddrs.h>)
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

std::string netmask_from_prefix(bool ipv4, unsigned prefix_length) {
  return ipv4 ? netmask_text<asio::ip::address_v4>(prefix_length)
              : netmask_text<asio::ip::address_v6>(prefix_length);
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
