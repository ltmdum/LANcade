#include "plugins/game-master-role.hpp"

#include <optional>
#include <string>
#include <utility>

#include "shared/types.hpp"

namespace lancade {

GameMasterRole::GameMasterRole(std::string key, bool first_player_game_master)
    : key_(std::move(key)), first_player_game_master_(first_player_game_master) {}

const std::string& GameMasterRole::key() const { return key_; }

GameMasterTakeoverState GameMasterRole::state(bool game_needs_game_master) const {
  // With no Game Master yet, players may ask only when the first player may become Game Master.
  return {.available = game_needs_game_master && first_player_game_master_,
          .no_game_master_yet = true};
}

}  // namespace lancade
