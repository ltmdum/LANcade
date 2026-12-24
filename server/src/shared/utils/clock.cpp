#include "shared/utils/clock.hpp"

#include <asio/io_context.hpp>
#include <asio/post.hpp>
#include <asio/steady_timer.hpp>
#include <chrono>
#include <cstdint>
#include <functional>
#include <memory>
#include <optional>
#include <system_error>
#include <utility>
#include <vector>

namespace lancade {

Timer::Timer(std::function<void()> cancel) noexcept : cancel_(std::move(cancel)) {}

Timer::~Timer() { cancel(); }

Timer::Timer(Timer&& other) noexcept : cancel_(std::exchange(other.cancel_, nullptr)) {}

Timer& Timer::operator=(Timer&& other) noexcept {
  if (this != &other) {
    cancel();
    cancel_ = std::exchange(other.cancel_, nullptr);
  }
  return *this;
}

void Timer::cancel() noexcept {
  if (cancel_) {
    std::exchange(cancel_, nullptr)();
  }
}

/// A timer of the real clock. The wait for it holds it, so it lives until its callback has run
/// for the last time; handles and the clock hold it weakly.
struct RealClock::Scheduled {
  /// The wait, until cancelled: destroying it ends the wait at once, and nothing runs after.
  std::optional<asio::steady_timer> wait;
  std::function<void()> callback;
  /// How often it repeats; nullopt for a one-off timer.
  std::optional<std::chrono::milliseconds> interval;
};

void RealClock::arm(const std::shared_ptr<Scheduled>& timer) {
  auto& wait = timer->wait;
  if (!wait) {
    return;
  }
  wait->async_wait([timer](std::error_code error) {
    auto& waited = timer->wait;
    if (error || !waited) {
      return;
    }
    if (const auto interval = timer->interval) {
      // As Node's setInterval: the next run is an interval after this one, never a catch-up.
      waited->expires_after(*interval);
      arm(timer);
    }
    timer->callback();
  });
}

void RealClock::cancel(Scheduled& timer) noexcept { timer.wait.reset(); }

Timer Clock::set_timeout(std::function<void()> callback, std::chrono::milliseconds delay) {
  return schedule(std::move(callback), delay, false);
}

Timer Clock::set_interval(std::function<void()> callback, std::chrono::milliseconds interval) {
  return schedule(std::move(callback), interval, true);
}

RealClock::RealClock(asio::io_context& io) : io_(io) {}

RealClock::~RealClock() { stop(); }

std::int64_t RealClock::now() const {
  return std::chrono::duration_cast<std::chrono::milliseconds>(
             std::chrono::system_clock::now().time_since_epoch())
      .count();
}

void RealClock::defer(std::function<void()> work) {
  if (!stopped_) {
    asio::post(io_, std::move(work));
  }
}

void RealClock::stop() noexcept {
  stopped_ = true;
  for (const auto& timer : std::exchange(timers_, {})) {
    if (const auto scheduled = timer.lock()) {
      cancel(*scheduled);
    }
  }
}

Timer RealClock::schedule(std::function<void()> callback, std::chrono::milliseconds delay,
                          bool repeat) {
  if (stopped_) {
    return {};
  }
  auto scheduled =
      std::make_shared<Scheduled>(Scheduled{asio::steady_timer(io_, delay), std::move(callback),
                                            repeat ? std::optional(delay) : std::nullopt});
  std::erase_if(timers_, [](const auto& timer) { return timer.expired(); });
  timers_.push_back(scheduled);
  arm(scheduled);
  return handle(scheduled, &RealClock::cancel);
}

}  // namespace lancade
