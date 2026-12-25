#include "shared/utils/rate-limiter.hpp"

#include <chrono>
#include <cstdint>
#include <map>
#include <string>
#include <string_view>

#include "shared/utils/clock.hpp"
#include "shared/utils/lan-address.hpp"

namespace lancade {

RateLimiter::RateLimiter(int max_attempts, std::chrono::milliseconds cooldown, const Clock& clock)
    : max_attempts_(max_attempts), cooldown_(cooldown), clock_(&clock) {}

std::chrono::seconds RateLimiter::blocked_for(std::string_view ip) {
  const std::int64_t now = clock_->now();
  // Forget each block that has ended, and the failures of each device that hasn't failed lately.
  std::erase_if(attempts_, [this, now](const auto& entry) {
    const Attempts& record = entry.second;
    return record.blocked_until ? now >= *record.blocked_until
                                : now > record.last_attempt + cooldown_.count();
  });
  const auto found = attempts_.find(unmapped(ip));
  const std::int64_t until =
      found == attempts_.end() ? now : found->second.blocked_until.value_or(now);
  return std::chrono::ceil<std::chrono::seconds>(std::chrono::milliseconds(until - now));
}

bool RateLimiter::record_failure(std::string_view ip) {
  const std::int64_t now = clock_->now();
  Attempts& record = attempts_.try_emplace(std::string(unmapped(ip))).first->second;
  record.count += 1;
  record.last_attempt = now;
  if (record.count >= max_attempts_ && !record.blocked_until) {
    record.blocked_until = now + cooldown_.count();
    return true;
  }
  return false;
}

}  // namespace lancade
