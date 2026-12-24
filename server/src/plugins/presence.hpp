// Who is holding the game up, and whose device has gone quiet.
#pragma once

#include <chrono>
#include <cstdint>
#include <map>
#include <string>
#include <vector>

#include "plugins/types.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {

/// How long the game must wait on a player before they count as inactive.
inline constexpr std::chrono::milliseconds kInactiveAfter{15'000};

/// How long a device can go without a heartbeat before its player counts as offline.
inline constexpr std::chrono::milliseconds kOfflineAfter{15'000};

/// Who is holding the game up and whose device has gone quiet. A player is inactive once the
/// game has waited on them for kInactiveAfter, and offline once their device has sent no
/// heartbeat for kOfflineAfter. Neither ever removes anyone; they tell the Game Master who they
/// may eject.
class Presence {
 public:
  /**
   * @brief Tracking for a session.
   * @param clock Where the time is read. It must outlive the tracking.
   */
  explicit Presence(const Clock& clock);

  /**
   * @brief Brings the inactive and offline players up to date. Call this whenever the game
   * changes and about once a second, so players are marked on time.
   * @param game The current game, which says who it is waiting on.
   * @param player_ids Everyone in the session: players and waiting players.
   * @return True when anyone became, or stopped being, inactive or offline.
   */
  bool track(const Game& game, const std::vector<std::string>& player_ids);

  /**
   * @brief Records that a player's device is still there.
   * @param player_id The player's ID.
   */
  void heartbeat(const std::string& player_id);

  /**
   * @brief The players who were inactive when last tracked.
   * @return Their IDs, sorted.
   */
  [[nodiscard]] const std::vector<std::string>& inactive() const;

  /**
   * @brief The players who were offline when last tracked.
   * @return Their IDs, sorted.
   */
  [[nodiscard]] const std::vector<std::string>& offline() const;

  /// @brief Forgets everyone, as when the session resets.
  void clear();

 private:
  /// Times by player ID.
  using Times = std::map<std::string, std::int64_t, std::less<>>;

  const Clock* clock_;
  /// Since when the game has waited on each player it is waiting on.
  Times waited_on_since_;
  /// When each player's device was last heard from.
  Times last_seen_;
  std::vector<std::string> inactive_;
  std::vector<std::string> offline_;
};

}  // namespace lancade
