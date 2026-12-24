// Refusing a device that keeps failing the key check, by its address.
#pragma once

#include <chrono>
#include <cstdint>
#include <functional>
#include <map>
#include <optional>
#include <string>
#include <string_view>

#include "shared/utils/clock.hpp"

namespace lancade {

/// Counts each device's failed attempts, and blocks a device for a cooldown once it reaches the
/// most it may make. Entries whose time is up go each time a device is checked, so the record
/// stays small.
class RateLimiter {
 public:
  /**
   * @brief A limiter with no failures recorded.
   * @param max_attempts The failures that block a device.
   * @param cooldown How long a device stays blocked, and how long its failures count.
   * @param clock Where it reads the time. It must outlive the limiter.
   */
  RateLimiter(int max_attempts, std::chrono::milliseconds cooldown, const Clock& clock);

  /**
   * @brief How long a device must still wait.
   * @param ip The device's address; an IPv4-mapped IPv6 address counts as its IPv4 address.
   * @return The whole seconds left, rounded up; zero when it isn't blocked.
   */
  [[nodiscard]] std::chrono::seconds blocked_for(std::string_view ip);

  /**
   * @brief Counts a failed attempt, blocking the device for the cooldown when it reaches the
   * most it may make.
   * @param ip The device's address.
   * @return True when this failure blocked it.
   */
  bool record_failure(std::string_view ip);

 private:
  /// A device's failures.
  struct Attempts {
    int count = 0;
    /// When its block ends, in milliseconds since the epoch, once it is blocked.
    std::optional<std::int64_t> blocked_until;
    /// When it last failed, in milliseconds since the epoch.
    std::int64_t last_attempt = 0;
  };

  int max_attempts_;
  std::chrono::milliseconds cooldown_;
  const Clock* clock_;
  std::map<std::string, Attempts, std::less<>> attempts_;
};

}  // namespace lancade
