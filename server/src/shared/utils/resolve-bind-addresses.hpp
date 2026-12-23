// Which address the server listens on.
#pragma once

#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace lancade {

/// What the error starts with when there is no local network to listen on, so a host program can
/// tell the person to connect to one.
inline constexpr std::string_view kNoLanNetwork = "NO_LAN_NETWORK";

/**
 * @brief Picks the address to listen on. The server only ever listens on one private LAN (or
 * loopback) address, never on every network, and refuses to start when there is no LAN.
 * @param explicit_host `HOST`, or nullopt when it isn't set. It must be a private or loopback
 * IP address.
 * @param lan_addresses The private IPv4 addresses found on the machine, best first.
 * @return The address.
 * @throws std::runtime_error When `HOST` isn't a private or loopback IP address, or when it isn't
 * set and there is no LAN address.
 */
[[nodiscard]] std::string resolve_bind_address(const std::optional<std::string>& explicit_host,
                                               const std::vector<std::string>& lan_addresses);

}  // namespace lancade
