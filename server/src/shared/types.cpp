#include "shared/types.hpp"

#include <nlohmann/json.hpp>

#include "shared/utils/json-object.hpp"

namespace lancade {

void to_json(nlohmann::ordered_json& json, const PlayerInfo& player) {
  json = json_object({{"id", player.id}, {"name", player.name}});
}

void to_json(nlohmann::ordered_json& json, const GameInfo& game) {
  json = json_object({{"id", game.id}, {"name", game.name}});
}

void to_json(nlohmann::ordered_json& json, const CategorySettings& settings) {
  json = json_object({{"categories", settings.categories},
                      {"selectedCategories", settings.selected_categories},
                      {"selectedCategory", settings.selected_category},
                      {"categoryMode", settings.category_mode}});
}

void to_json(nlohmann::ordered_json& json, const EjectionNotice& notice) {
  json = json_object({{"name", notice.name}, {"ended", nullable(notice.ended)}});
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

void to_json(nlohmann::ordered_json& json, const GuessResult& result) {
  json = json_object({{"letters", result.letters},
                      {"correctCount", result.correct_count},
                      {"presentCount", result.present_count}});
}

}  // namespace lancade
