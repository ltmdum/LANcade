// Which addresses are on the local network.
#pragma once

#include <string_view>

namespace lancade {

/**
 * @brief Whether an address is private: RFC 1918 IPv4, loopback, or IPv6 unique-local or
 * link-local. An IPv4-mapped IPv6 address is unwrapped first. Read as text, as Node's
 * `isPrivateIp` reads it.
 * @param address The address, such as a socket's remote address; empty when unknown.
 * @return True when it is private.
 */
[[nodiscard]] bool is_private_ip(std::string_view address);

}  // namespace lancade
