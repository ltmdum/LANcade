// Who holds the Game Master role.
#pragma once

#include <string>

#include "shared/types.hpp"

namespace lancade {

/// Who holds the Game Master role: its key, and whether players may take it over. Here no Game
/// Master page has connected yet: LANcade#71 adds connecting, heartbeats, which player the Game
/// Master plays as, the take-over and the key changing hands.
class GameMasterRole {
 public:
  /**
   * @brief The role for a session.
   * @param key The Game Master key.
   * @param first_player_game_master Whether the first player to ask becomes Game Master before
   * any Game Master connects (`FIRST_PLAYER_GAME_MASTER`).
   */
  GameMasterRole(std::string key, bool first_player_game_master);

  /**
   * @brief The current Game Master key.
   * @return It.
   */
  [[nodiscard]] const std::string& key() const;

  /**
   * @brief The take-over state everyone sees.
   * @param game_needs_game_master Whether the game is at a point only the Game Master can move
   * on from.
   * @return It.
   */
  [[nodiscard]] GameMasterTakeoverState state(bool game_needs_game_master) const;

 private:
  std::string key_;
  bool first_player_game_master_;
};

}  // namespace lancade
