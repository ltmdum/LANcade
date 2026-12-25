#include "shared/utils/resolve-bind-addresses.hpp"

#include <asio/ip/address.hpp>
#include <optional>
#include <stdexcept>
#include <string>
#include <system_error>
#include <vector>

#include "shared/utils/lan-address.hpp"

namespace lancade {

std::string resolve_bind_address(const std::optional<std::string>& explicit_host,
                                 const std::vector<std::string>& lan_addresses) {
  if (explicit_host) {
    std::error_code not_an_address;
    (void)asio::ip::make_address(*explicit_host, not_an_address);
    if (not_an_address || !is_lan_address(*explicit_host)) {
      throw std::runtime_error(
          "HOST must be a private network, loopback or 192.0.2.x IP address (got \"" +
          *explicit_host + "\"). LANcade never listens on every network or on public addresses.");
    }
    return *explicit_host;
  }
  if (lan_addresses.empty()) {
    throw std::runtime_error(std::string(kNoLanNetwork) +
                             ": No local network found, so the server did not start. Connect to "
                             "Wi-Fi or turn on a hotspot, then start the server again.");
  }
  return lan_addresses.front();
}

}  // namespace lancade
