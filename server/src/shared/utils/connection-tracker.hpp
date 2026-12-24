// Counts the open event streams per device and in all, so neither runs the server out of room.
#pragma once

#include <cstddef>
#include <cstdint>
#include <functional>
#include <map>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <string_view>

namespace lancade {

/// The most event streams one device may hold open.
inline constexpr std::size_t kSseMaxPerIp = 5;

/// The most event streams open in all.
inline constexpr std::size_t kSseMaxGlobal = 25;

/// Why a device may not open another event stream.
enum class ConnectionRefusal : std::uint8_t {
  /// The device already holds its most: a 429.
  too_many_connections,
  /// The server already holds its most: a 503.
  server_busy,
};

// A refusal as JSON: its error code, such as `server_busy`.
NLOHMANN_JSON_SERIALIZE_ENUM(ConnectionRefusal,
                             {{ConnectionRefusal::too_many_connections, "too_many_connections"},
                              {ConnectionRefusal::server_busy, "server_busy"}})

/// Counts the open event streams per device and in all, and refuses a new one past
/// kSseMaxPerIp on its device or kSseMaxGlobal in all. A device's IPv4-mapped IPv6 address
/// counts as its IPv4 address.
class ConnectionTracker {
 public:
  /**
   * @brief Whether a device may open another event stream.
   * @param ip The device's address.
   * @return Nullopt when it may; otherwise why not, the total checked first.
   */
  [[nodiscard]] std::optional<ConnectionRefusal> can_connect(std::string_view ip) const;

  /**
   * @brief Counts an event stream a device has opened.
   * @param ip The device's address.
   */
  void add(std::string_view ip);

  /**
   * @brief Frees the slot of an event stream a device has closed.
   * @param ip The device's address, as `add` counted it.
   */
  void remove(std::string_view ip);

 private:
  /// The open event streams by device.
  std::map<std::string, std::size_t, std::less<>> counts_per_ip_;
  /// The open event streams in all.
  std::size_t global_count_ = 0;
};

}  // namespace lancade
