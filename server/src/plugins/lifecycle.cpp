#include "plugins/lifecycle.hpp"

#include "plugins/types.hpp"
#include "shared/types.hpp"

namespace lancade {

bool can_switch_games(const Game& game) {
  const LifecycleStage stage = game.get_lifecycle_stage();
  return stage == LifecycleStage::lobby || stage == LifecycleStage::complete;
}

}  // namespace lancade
