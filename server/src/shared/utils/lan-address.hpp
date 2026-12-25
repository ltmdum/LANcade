// Which addresses are on the local network.
#pragma once

#include <array>
#include <optional>
#include <string_view>

namespace lancade {

/// The four numbers of a dotted address or netmask; nullopt for a part with no leading digits.
using Octets = std::array<std::optional<int>, 4>;

/**
 * @brief Reads dotted text as Node's helpers do, with `split('.')` and `parseInt`: each part's
 * leading digits.
 * @param text The text, such as `192.168.1.5` or `255.255.255.0`.
 * @return The four numbers, or nullopt unless there are exactly four parts.
 */
[[nodiscard]] std::optional<Octets> dotted_quad(std::string_view text);

/**
 * @brief An address without the prefix of an IPv4-mapped IPv6 address, so a device that
 * connects both ways is one device.
 * @param address The address, such as `::ffff:192.168.1.5`.
 * @return It without the prefix, such as `192.168.1.5`.
 */
[[nodiscard]] std::string_view unmapped(std::string_view address);

/**
 * @brief Whether an address is on the LAN: private (RFC 1918 IPv4, loopback, IPv6 unique-local
 * or link-local), or in 192.0.2.0/24 (a beacon's hotspot uses this documentation range, never on
 * the internet, so Android runs its connectivity check there). An IPv4-mapped IPv6 address is
 * unwrapped first. Read as text, as Node's `isLanAddress` reads it.
 * @param address The address, such as a socket's remote address; empty when unknown.
 * @return True when it is on the LAN.
 */
[[nodiscard]] bool is_lan_address(std::string_view address);

}  // namespace lancade
