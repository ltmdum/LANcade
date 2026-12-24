// The machine's network interfaces, and a warning when one may be shared with strangers.
#pragma once

#include <string>

#include "server/log.hpp"
#include "shared/utils/lan-addresses.hpp"

struct ifaddrs;

namespace lancade {

/**
 * @brief The network interfaces that are up and running, with their IPv4 and IPv6 addresses, as
 * Node's `os.networkInterfaces()` lists them: from `getifaddrs`, or `GetAdaptersAddresses` on
 * Windows, where they are named as Node names them there (`Wi-Fi`, `Ethernet`).
 * @return The interfaces; empty where the platform can't list them.
 */
[[nodiscard]] NetworkInterfaces list_network_interfaces();

/**
 * @brief The netmask of a prefix length, as Node writes it. Windows gives an address's prefix
 * length where `getifaddrs` gives its netmask.
 * @param ipv4 Whether the address is IPv4.
 * @param prefix_length How many leading bits are set; more than the address has sets them all.
 * @return The netmask, such as `255.255.252.0` for IPv4 /22 or `ffff:ffff:ffff:ffff::` for IPv6
 * /64.
 */
[[nodiscard]] std::string netmask_from_prefix(bool ipv4, unsigned prefix_length);

/**
 * @brief The interfaces of a `getifaddrs` list that are up and running, with their IPv4 and IPv6
 * addresses, as libuv picks them for Node. Defined only where `getifaddrs` exists.
 * @param list The list's first entry, or null.
 * @return The interfaces, in the order they first appear.
 */
[[nodiscard]] NetworkInterfaces interfaces_from(const ifaddrs* list);

/**
 * @brief Warns if any private interface is on a suspiciously large subnet. Home networks are
 * typically /24 (254 hosts); one larger than /22 (about 1022 hosts) suggests a public, shared or
 * enterprise network where untrusted devices may be present.
 * @param interfaces The network interfaces.
 * @param log Where the warning goes.
 */
void warn_if_untrusted_network(const NetworkInterfaces& interfaces, const Log& log);

}  // namespace lancade
