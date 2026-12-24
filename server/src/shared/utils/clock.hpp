// Where the server, games and plugins read the time and set timers: the real clock, or the test
// host's virtual one.
#pragma once

#include <asio/io_context.hpp>
#include <chrono>
#include <cstdint>
#include <functional>
#include <memory>
#include <vector>

namespace lancade {

/// A callback a clock runs later. Destroying the handle cancels it, as does `cancel()`.
class Timer {
 public:
  /// A handle to no timer.
  Timer() = default;

  /**
   * @brief A handle that cancels a timer.
   * @param cancel Stops the timer's callback from running again; safe to call more than once.
   */
  explicit Timer(std::function<void()> cancel) noexcept;

  /// Cancels the timer.
  ~Timer();

  Timer(const Timer&) = delete;
  Timer& operator=(const Timer&) = delete;

  /**
   * @brief Takes over another handle's timer.
   * @param other The handle, left handling no timer.
   */
  Timer(Timer&& other) noexcept;

  /**
   * @brief Cancels this handle's timer, then takes over another's.
   * @param other The handle, left handling no timer.
   * @return This handle.
   */
  Timer& operator=(Timer&& other) noexcept;

  /// Stops the callback from running again. Does nothing once a one-off timer has run.
  void cancel() noexcept;

 private:
  std::function<void()> cancel_;
};

/// Where the server, games and plugins read the time and set timers. The host program chooses
/// it: the real clock, or the test host's virtual one. Callbacks run on the server's event loop.
class Clock {
 public:
  Clock() = default;
  Clock(const Clock&) = delete;
  Clock& operator=(const Clock&) = delete;
  Clock(Clock&&) = delete;
  Clock& operator=(Clock&&) = delete;
  virtual ~Clock() = default;

  /**
   * @brief The current time.
   * @return Milliseconds since the Unix epoch, like `Date.now()`.
   */
  [[nodiscard]] virtual std::int64_t now() const = 0;

  /**
   * @brief Runs a callback once, after a delay.
   * @param callback What to run.
   * @param delay How long to wait.
   * @return The timer.
   */
  [[nodiscard]] Timer set_timeout(std::function<void()> callback, std::chrono::milliseconds delay);

  /**
   * @brief Runs a callback repeatedly until the timer is cancelled.
   * @param callback What to run.
   * @param interval How long between runs.
   * @return The timer.
   */
  [[nodiscard]] Timer set_interval(std::function<void()> callback,
                                   std::chrono::milliseconds interval);

  /**
   * @brief Runs follow-up work once the callback or request handler running now has returned,
   * before the next timer, as Node's `queueMicrotask` does: for work that mustn't run in the
   * middle of a game's own change.
   * @param work What to run.
   */
  virtual void defer(std::function<void()> work) = 0;

  /**
   * @brief Tells a clock the host program passed in which event loop the server runs, as a run
   * starts, for follow-up work deferred outside the clock's own timers. The real clock is built
   * on its loop, so ignores this.
   * @param io The event loop. It must outlive the clock's use.
   */
  virtual void use_event_loop([[maybe_unused]] asio::io_context& io) {}

 protected:
  /**
   * @brief Sets a timer, as `set_timeout` and `set_interval` do.
   * @param callback What to run.
   * @param delay How long until it first runs.
   * @param repeat Whether it repeats every `delay`.
   * @return The timer.
   */
  [[nodiscard]] virtual Timer schedule(std::function<void()> callback,
                                       std::chrono::milliseconds delay, bool repeat) = 0;

  /**
   * @brief A handle on a timer a clock keeps. It holds the timer weakly, so it never keeps the
   * timer, or the clock, alive.
   * @param timer The timer.
   * @param cancel Stops the timer's callback from running again.
   * @return The handle.
   */
  template <typename Scheduled>
  [[nodiscard]] static Timer handle(const std::shared_ptr<Scheduled>& timer,
                                    void (*cancel)(Scheduled&) noexcept) {
    return Timer([weak = std::weak_ptr(timer), cancel] {
      if (const auto scheduled = weak.lock()) {
        cancel(*scheduled);
      }
    });
  }
};

/// The real clock: the wall time, and timers on the server's Asio event loop.
class RealClock final : public Clock {
 public:
  /**
   * @brief A clock whose timers run on an event loop.
   * @param io The event loop.
   */
  explicit RealClock(asio::io_context& io);

  /// Stops, so no timer of its runs later.
  ~RealClock() override;

  RealClock(const RealClock&) = delete;
  RealClock& operator=(const RealClock&) = delete;
  RealClock(RealClock&&) = delete;
  RealClock& operator=(RealClock&&) = delete;

  /// @copydoc Clock::now
  [[nodiscard]] std::int64_t now() const override;

  /// @copydoc Clock::defer
  void defer(std::function<void()> work) override;

  /// Cancels every timer, and runs none set later and no follow-up work deferred later, so the
  /// event loop can run out of work as the server stops.
  void stop() noexcept;

 private:
  struct Scheduled;

  /**
   * @brief Waits for a timer to fall due, then runs its callback, rearming first if it repeats.
   * A cancelled timer runs nothing.
   * @param timer The timer.
   */
  static void arm(const std::shared_ptr<Scheduled>& timer);

  /**
   * @brief Stops a timer's callback from running again.
   * @param timer The timer.
   */
  static void cancel(Scheduled& timer) noexcept;

  /// @copydoc Clock::schedule
  [[nodiscard]] Timer schedule(std::function<void()> callback, std::chrono::milliseconds delay,
                               bool repeat) override;

  asio::io_context& io_;
  /// Every timer set, to cancel on stop; a finished one has expired.
  std::vector<std::weak_ptr<Scheduled>> timers_;
  bool stopped_ = false;
};

}  // namespace lancade
