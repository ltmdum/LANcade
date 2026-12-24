#include "test-host/virtual-clock.hpp"

#include <asio/io_context.hpp>
#include <asio/post.hpp>
#include <chrono>
#include <cstdint>
#include <functional>
#include <memory>
#include <optional>
#include <utility>

#include "shared/utils/clock.hpp"

namespace lancade {

/// A timer of the virtual clock. Handles hold it weakly, so they never touch the clock.
struct VirtualClock::Scheduled {
  std::function<void()> callback;
  /// When it falls due.
  std::int64_t due = 0;
  /// How often it repeats; nullopt for a one-off timer.
  std::optional<std::chrono::milliseconds> interval;
  /// Its place in the order timers were set.
  std::uint64_t order = 0;
  bool cancelled = false;
};

VirtualClock::VirtualClock(std::int64_t start) : time_(start) {}

std::int64_t VirtualClock::now() const { return time_; }

void VirtualClock::advance(std::chrono::milliseconds by) {
  const std::int64_t target = time_ + by.count();
  run_deferred();
  while (const auto timer = take_next_due(target)) {
    time_ = timer->due;
    if (const auto interval = timer->interval) {
      timer->due += interval->count();
      add(timer);
    }
    timer->callback();
    run_deferred();
  }
  time_ = target;
}

void VirtualClock::defer(std::function<void()> work) {
  deferred_.push_back(std::move(work));
  // Inside advance, the work runs before the next timer, and this finds nothing left to run.
  if (loop_ != nullptr) {
    asio::post(*loop_, [this] { run_deferred(); });
  }
}

void VirtualClock::use_event_loop(asio::io_context& io) { loop_ = &io; }

void VirtualClock::run_deferred() {
  while (!deferred_.empty()) {
    const auto work = std::move(deferred_.front());
    deferred_.pop_front();
    work();
  }
}

Timer VirtualClock::schedule(std::function<void()> callback, std::chrono::milliseconds delay,
                             bool repeat) {
  auto timer = std::make_shared<Scheduled>(Scheduled{std::move(callback), time_ + delay.count(),
                                                     repeat ? std::optional(delay) : std::nullopt});
  add(timer);
  return handle(timer, &VirtualClock::cancel);
}

void VirtualClock::cancel(Scheduled& timer) noexcept { timer.cancelled = true; }

std::shared_ptr<VirtualClock::Scheduled> VirtualClock::take_next_due(std::int64_t until) {
  std::erase_if(timers_, [](const auto& entry) { return entry.second->cancelled; });
  std::shared_ptr<Scheduled> next;
  for (const auto& [order, timer] : timers_) {
    if (timer->due <= until && (!next || timer->due < next->due)) {
      next = timer;
    }
  }
  if (next) {
    timers_.erase(next->order);
  }
  return next;
}

void VirtualClock::add(const std::shared_ptr<Scheduled>& timer) {
  timer->order = next_order_++;
  timers_.emplace(timer->order, timer);
}

}  // namespace lancade
