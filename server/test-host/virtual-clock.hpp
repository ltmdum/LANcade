// The test host's clock, whose time moves only when the API suite says.
#pragma once

#include <asio/io_context.hpp>
#include <chrono>
#include <cstdint>
#include <deque>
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

  /**
   * @brief Moves the clock forward, running each timer that falls due on the way in deadline
   * order (the first set first, on a tie), with the clock set to its deadline. Follow-up work
   * already deferred runs first, and each timer's follow-up work runs before the next timer.
   * @param by How far.
   */
  void advance(std::chrono::milliseconds by);

  /// @copydoc Clock::defer
  /// Outside `advance`, the work runs on the event loop `use_event_loop` gave, or with no loop,
  /// as the next `advance` starts.
  void defer(std::function<void()> work) override;

  /// @copydoc Clock::use_event_loop
  void use_event_loop(asio::io_context& io) override;

 private:
  struct Scheduled;

  /// @copydoc Clock::schedule
  [[nodiscard]] Timer schedule(std::function<void()> callback, std::chrono::milliseconds delay,
                               bool repeat) override;

  /**
   * @brief Stops a timer's callback from running again.
   * @param timer The timer.
   */
  static void cancel(Scheduled& timer) noexcept;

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

  /// Runs the follow-up work deferred so far, and any it defers, in the order deferred.
  void run_deferred();

  std::int64_t time_;
  /// The timers, by the order they were set; a repeating one moves to the end each time it runs.
  std::map<std::uint64_t, std::shared_ptr<Scheduled>> timers_;
  std::uint64_t next_order_ = 0;
  /// Follow-up work not run yet.
  std::deque<std::function<void()>> deferred_;
  /// The server's event loop, once a run has started.
  asio::io_context* loop_ = nullptr;
};

}  // namespace lancade
