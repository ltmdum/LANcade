// Adding each finished game's medals to the session's tally.
#pragma once

#include <string>
#include <vector>

#include "plugins/types.hpp"
#include "shared/olympics.hpp"
#include "shared/stores/session-store.hpp"

namespace lancade {

/**
 * @brief Adds medal tallies up: each name's medals summed, names in the order first seen.
 * @param tallies The tallies.
 * @return The sum.
 */
[[nodiscard]] MedalTally merge_medal_tallies(const std::vector<MedalTally>& tallies);

/// Adds each finished game's medals to the session's tally, once per finish. Ejecting or
/// renaming a player on the results screen changes the podium but never awards or takes back
/// medals.
class MedalRecorder {
 public:
  /**
   * @brief A recorder for a session.
   * @param session The session, which holds the tally. It must outlive the recorder.
   */
  explicit MedalRecorder(Session& session);

  /**
   * @brief Adds the game's medals to the tally if it has just become complete. Call this
   * whenever the game changes; it does nothing otherwise.
   * @param game The current game.
   */
  void record(const Game& game);

  /**
   * @brief Moves a player's medals to their new name. Medals are kept by name, so this keeps
   * them with a player who changes their name. Players can't take a name that has medals, so
   * nothing is under the new name.
   * @param from The player's old name.
   * @param to Their new name.
   */
  void rename(const std::string& from, const std::string& to);

  /**
   * @brief Whether anyone has medals under a name, in any case.
   * @param name The name.
   * @return True when someone has.
   */
  [[nodiscard]] bool has_medals(const std::string& name) const;

 private:
  Session* session_;
  /// Whether the game's current finish has been awarded.
  bool awarded_ = false;
};

}  // namespace lancade
