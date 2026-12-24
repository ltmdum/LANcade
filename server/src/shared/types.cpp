#include "shared/types.hpp"

#include <array>
#include <cstddef>
#include <nlohmann/json.hpp>
#include <string_view>

#include "shared/utils/json-object.hpp"

namespace lancade {

void to_json(nlohmann::ordered_json& json, const PlayerInfo& player) {
  json = json_object({{"id", player.id}, {"name", player.name}});
}

void to_json(nlohmann::ordered_json& json, const GameInfo& game) {
  json = json_object({{"id", game.id}, {"name", game.name}});
}

void to_json(nlohmann::ordered_json& json, LifecycleStage stage) {
  static constexpr std::array<std::string_view, 4> kNames{"lobby", "playing", "between-rounds",
                                                          "complete"};
  json = kNames.at(static_cast<std::size_t>(stage));
}

}  // namespace lancade
