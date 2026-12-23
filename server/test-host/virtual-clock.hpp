// The test host's clock, whose time moves only when the API suite says.
#pragma once

#include <chrono>
#include <cstdint>
#include <functional>
#include <map>
#include <memory>

#include "shared/utils/clock.hpp"

namespace lancade {

/// Where the test host's clock starts: 2026-01-01T00:00:00Z, in milliseconds since the Unix
/// epoch.
inline constexpr std::int64_t kClockStart = 1767225600000;

/// A clock whose time moves only when told, as the test host's does. No shipped build has it.
class VirtualClock final : public Clock {
 public:
  /**
   * @brief A clock stopped at a time.
   * @param start The time, in milliseconds since the Unix epoch.
   */
  explicit VirtualClock(std::int64_t start);

  /// @copydoc Clock::now
  [[nodiscard]] std::int64_t now() const override;

  /// @copydoc Clock::set_timeout
  [[nodiscard]] Timer set_timeout(std::function<void()> callback,
                                  std::chrono::milliseconds delay) override;

  /// @copydoc Clock::set_interval
  [[nodiscard]] Timer set_interval(std::function<void()> callback,
                                   std::chrono::milliseconds interval) override;

  /**
   * @brief Moves the clock forward, running each timer that falls due on the way in deadline
   * order (the first set first, on a tie), with the clock set to its deadline.
   * @param by How far.
   */
  void advance(std::chrono::milliseconds by);

 private:
  struct Scheduled;

  /**
   * @brief Sets a timer.
   * @param callback What to run.
   * @param delay How long from now it is due.
   * @param repeat Whether it repeats every `delay`.
   * @return The timer.
   */
  Timer schedule(std::function<void()> callback, std::chrono::milliseconds delay, bool repeat);

  /**
   * @brief Takes the timer that falls due first by a time, forgetting cancelled ones.
   * @param until The latest deadline to consider.
   * @return The timer, or null when none is due.
   */
  std::shared_ptr<Scheduled> take_next_due(std::int64_t until);

  /**
   * @brief Adds a timer after every timer set so far.
   * @param timer The timer.
   */
  void add(const std::shared_ptr<Scheduled>& timer);

  std::int64_t time_;
  /// The timers, by the order they were set; a repeating one moves to the end each time it runs.
  std::map<std::uint64_t, std::shared_ptr<Scheduled>> timers_;
  std::uint64_t next_order_ = 0;
};

}  // namespace lancade
