#include "plugins/presence.hpp"

#include <chrono>
#include <cstdint>
#include <set>
#include <string>
#include <utility>
#include <vector>

#include "plugins/types.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {
namespace {

/**
 * @brief Keeps a time map's keys in line with a set of IDs: drops the IDs that have left, and
 * starts new ones at a time.
 * @param times Times by player ID.
 * @param ids The IDs that should be there.
 * @param time The time for an ID not seen before.
 */
template <typename Times>
void sync_keys(Times& times, const std::set<std::string, std::less<>>& ids, std::int64_t time) {
  std::erase_if(times, [&ids](const auto& entry) { return !ids.contains(entry.first); });
  for (const std::string& id : ids) {
    times.try_emplace(id, time);
  }
}

/**
 * @brief The IDs whose time is at least an age.
 * @param times Times by player ID, in ID order.
 * @param time The time now.
 * @param age The age.
 * @return The IDs, sorted.
 */
template <typename Times>
std::vector<std::string> older_than(const Times& times, std::int64_t time,
                                    std::chrono::milliseconds age) {
  std::vector<std::string> ids;
  for (const auto& [id, since] : times) {
    if (time - since >= age.count()) {
      ids.push_back(id);
    }
  }
  return ids;
}

}  // namespace

Presence::Presence(const Clock& clock) : clock_(&clock) {}

bool Presence::track(const Game& game, const std::vector<std::string>& player_ids) {
  const std::int64_t time = clock_->now();
  const auto waiting_on = game.get_waiting_on();
  sync_keys(waited_on_since_, {waiting_on.begin(), waiting_on.end()}, time);
  sync_keys(last_seen_, {player_ids.begin(), player_ids.end()}, time);
  auto inactive = older_than(waited_on_since_, time, kInactiveAfter);
  auto offline = older_than(last_seen_, time, kOfflineAfter);
  const bool changed = inactive != inactive_ || offline != offline_;
  inactive_ = std::move(inactive);
  offline_ = std::move(offline);
  return changed;
}

void Presence::heartbeat(const std::string& player_id) {
  last_seen_.insert_or_assign(player_id, clock_->now());
}

const std::vector<std::string>& Presence::inactive() const { return inactive_; }

const std::vector<std::string>& Presence::offline() const { return offline_; }

void Presence::clear() {
  waited_on_since_.clear();
  last_seen_.clear();
  inactive_.clear();
  offline_.clear();
}

}  // namespace lancade
