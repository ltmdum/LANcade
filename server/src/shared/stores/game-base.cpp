#include "shared/stores/game-base.hpp"

#include <nlohmann/json.hpp>
#include <utility>

#include "plugins/types.hpp"
#include "shared/types.hpp"
#include "shared/utils/json-object.hpp"

namespace lancade {

void to_json(nlohmann::ordered_json& json, const BaseState& state) {
  json = json_object({{"serverTime", state.server_time},
                      {"players", state.players},
                      {"settings", state.settings}});
}

BaseState build_base_state(const GameContext& context, CategorySettings settings) {
  return {.server_time = context.clock().now(),
          .players = context.player_store().list_players(),
          .settings = std::move(settings)};
}

}  // namespace lancade
