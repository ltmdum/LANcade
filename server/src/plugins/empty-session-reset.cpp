#include "plugins/empty-session-reset.hpp"

#include <chrono>
#include <cstdint>
#include <functional>
#include <utility>

#include "plugins/presence.hpp"
#include "shared/stores/session-store.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {

EmptySessionReset::EmptySessionReset(const Clock& clock, std::chrono::milliseconds after,
                                     SessionParts session, std::function<void()> on_reset)
    : clock_(&clock), after_(after), session_(session), on_reset_(std::move(on_reset)) {}

void EmptySessionReset::heartbeat() { last_heartbeat_ = clock_->now(); }

void EmptySessionReset::tick() {
  if (!last_heartbeat_) {
    return;
  }
  const std::int64_t now = clock_->now();
  if (now - *last_heartbeat_ < kOfflineAfter.count()) {
    empty_since_.reset();
    return;
  }
  empty_since_ = empty_since_.value_or(now);
  if (now - *empty_since_ < after_.count()) {
    return;
  }
  last_heartbeat_.reset();
  empty_since_.reset();
  reset();
}

void EmptySessionReset::reset() {
  session_.player_store->clear();
  session_.waiting_players->clear();
  session_.presence->clear();
  *session_.session = Session{};
  session_.player_colours->clear();
  session_.game_master_role->reset();
  on_reset_();
}

}  // namespace lancade
