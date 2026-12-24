#include "shared/utils/connection-tracker.hpp"

#include <cstddef>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <string_view>

namespace lancade {
namespace {

/**
 * @brief A device's address as it is counted: an IPv4-mapped IPv6 address as its IPv4 address.
 * @param ip The address.
 * @return It, normalised.
 */
std::string_view normalise_ip(std::string_view ip) {
  constexpr std::string_view kMapped = "::ffff:";
  return ip.starts_with(kMapped) ? ip.substr(kMapped.size()) : ip;
}

}  // namespace

void to_json(nlohmann::ordered_json& json, ConnectionRefusal refusal) {
  json = refusal == ConnectionRefusal::server_busy ? "server_busy" : "too_many_connections";
}

std::optional<ConnectionRefusal> ConnectionTracker::can_connect(std::string_view ip) const {
  if (global_count_ >= kSseMaxGlobal) {
    return ConnectionRefusal::server_busy;
  }
  const auto found = counts_per_ip_.find(normalise_ip(ip));
  if (found != counts_per_ip_.end() && found->second >= kSseMaxPerIp) {
    return ConnectionRefusal::too_many_connections;
  }
  return std::nullopt;
}

void ConnectionTracker::add(std::string_view ip) {
  ++counts_per_ip_[std::string(normalise_ip(ip))];
  ++global_count_;
}

void ConnectionTracker::remove(std::string_view ip) {
  const auto found = counts_per_ip_.find(normalise_ip(ip));
  if (--found->second == 0) {
    counts_per_ip_.erase(found);
  }
  --global_count_;
}

}  // namespace lancade
