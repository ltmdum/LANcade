// Which local network addresses the server may listen on.
#pragma once

#include <string>
#include <vector>

namespace lancade {

/// One address of a network interface, as Node's `os.networkInterfaces()` gives it.
struct InterfaceAddress {
  /// The address, such as `192.168.1.20` or `fe80::1`.
  std::string address;
  /// Its netmask, such as `255.255.255.0`.
  std::string netmask;
  /// Whether it is IPv4.
  bool ipv4 = false;
  /// Whether the interface is loopback.
  bool internal = false;

  /// Equal when every field is.
  friend bool operator==(const InterfaceAddress&, const InterfaceAddress&) = default;
};

/// A network interface and its addresses.
struct NetworkInterface {
  /// The operating system's name for it, such as `wlan0` or `bridge100`.
  std::string name;
  /// Its addresses, in the order the operating system lists them.
  std::vector<InterfaceAddress> addresses;

  /// Equal when every field is.
  friend bool operator==(const NetworkInterface&, const NetworkInterface&) = default;
};

/// Every network interface, in the order the operating system lists them.
using NetworkInterfaces = std::vector<NetworkInterface>;

/**
 * @brief The local network addresses the server may listen on, best first: the phone's hotspot,
 * then Wi-Fi, then Ethernet, then anything else private. Mobile data and VPNs are never included.
 * @param interfaces The network interfaces.
 * @return IPv4 addresses, best first, each once; empty when there's no local network.
 */
[[nodiscard]] std::vector<std::string> choose_lan_addresses(const NetworkInterfaces& interfaces);

}  // namespace lancade
