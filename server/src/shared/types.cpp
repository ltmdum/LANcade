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

void to_json(nlohmann::ordered_json& json, const CategorySettings& settings) {
  json = json_object(
      {{"categories", settings.categories}, {"selectedCategory", settings.selected_category}});
}

void to_json(nlohmann::ordered_json& json, const EjectionNotice& notice) {
  nlohmann::ordered_json ended = nullptr;
  if (notice.ended) {
    ended = *notice.ended == EjectionEnded::round ? "round" : "game";
  }
  json = json_object({{"name", notice.name}, {"ended", ended}});
}

void to_json(nlohmann::ordered_json& json, const PendingTakeover& request) {
  json = json_object(
      {{"playerId", request.player_id}, {"name", request.name}, {"endsAt", request.ends_at}});
}

void to_json(nlohmann::ordered_json& json, const GameMasterTakeoverState& state) {
  json = json_object({{"available", state.available},
                      {"noGameMasterYet", state.no_game_master_yet},
                      {"request", nullable(state.request)}});
}

}  // namespace lancade
