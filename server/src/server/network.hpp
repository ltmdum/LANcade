// The machine's network interfaces, and a warning when one may be shared with strangers.
#pragma once

#include "server/log.hpp"
#include "shared/utils/lan-addresses.hpp"

struct ifaddrs;

namespace lancade {

/**
 * @brief The network interfaces that are up and running, with their IPv4 and IPv6 addresses, as
 * Node's `os.networkInterfaces()` lists them.
 * @return The interfaces; empty where the platform can't list them (`getifaddrs` is missing).
 */
[[nodiscard]] NetworkInterfaces list_network_interfaces();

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
