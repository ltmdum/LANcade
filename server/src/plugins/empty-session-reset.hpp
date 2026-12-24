// Resetting the session once nobody has been connected for a while.
#pragma once

#include <chrono>
#include <cstdint>
#include <functional>
#include <optional>

#include "plugins/game-master-role.hpp"
#include "plugins/player-colours.hpp"
#include "plugins/presence.hpp"
#include "plugins/waiting-players.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/stores/session-store.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {

/// Everything a session remembers that a reset forgets. Each part must outlive the reset.
struct SessionParts {
  PlayerStore* player_store = nullptr;
  WaitingPlayers* waiting_players = nullptr;
  Presence* presence = nullptr;
  Session* session = nullptr;
  PlayerColours* player_colours = nullptr;
  GameMasterRole* game_master_role = nullptr;
};

/// Resets the session once no device has been connected for a while, so whoever arrives next
/// starts fresh instead of seeing medals from people who have gone. A device counts as
/// connected until it has sent no heartbeat for kOfflineAfter: a phone that leaves the Wi-Fi can
/// leave its live connection open for many minutes, so open connections aren't counted. A reset
/// forgets the players, the last ejection, who was inactive or offline, the medals, used words,
/// players' colours and who the Game Master is. Only a session a device has visited resets: an
/// untouched one is already fresh.
class EmptySessionReset {
 public:
  /**
   * @brief The reset for a session.
   * @param clock Where the time is read. It must outlive the reset.
   * @param after How long the server must be empty (`RESET_WHEN_EMPTY_MS`).
   * @param session The session's parts.
   * @param on_reset What else resetting does, such as going back to the default game.
   */
  EmptySessionReset(const Clock& clock, std::chrono::milliseconds after, SessionParts session,
                    std::function<void()> on_reset);

  /// @brief Records that a device is still there. Call for every heartbeat.
  void heartbeat();

  /// @brief Resets the session if it has been empty long enough. Call about once a second.
  void tick();

 private:
  /// @brief Forgets everything the session remembers, then calls `on_reset`.
  void reset();

  const Clock* clock_;
  std::chrono::milliseconds after_;
  SessionParts session_;
  std::function<void()> on_reset_;
  /// When a device last sent a heartbeat; nullopt before the first, and after a reset.
  std::optional<std::int64_t> last_heartbeat_;
  /// Since when no device has been connected; nullopt while one is.
  std::optional<std::int64_t> empty_since_;
};

}  // namespace lancade
