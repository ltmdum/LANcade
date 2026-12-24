// What every game's state starts with.
#pragma once

#include <cstdint>
#include <nlohmann/json.hpp>
#include <vector>

#include "plugins/types.hpp"
#include "shared/types.hpp"

namespace lancade {

/// `BaseState`: the keys every game's state starts with.
struct BaseState {
  /// The server's time, so devices can count down against it.
  std::int64_t server_time = 0;
  std::vector<PlayerInfo> players;
  CategorySettings settings;
};

/**
 * @brief Writes the base state as JSON. A game adds its own keys after these.
 * @param json Where.
 * @param state The base state.
 */
void to_json(nlohmann::ordered_json& json, const BaseState& state);

/**
 * @brief The base state now: `buildBaseState`.
 * @param context The game's context: its clock and players.
 * @param settings The game's categories, offered and chosen. A game without categories offers
 * none, with `General` chosen.
 * @return It.
 */
[[nodiscard]] BaseState build_base_state(const GameContext& context,
                                         CategorySettings settings = {
                                             .categories = {}, .selected_category = "General"});

}  // namespace lancade
