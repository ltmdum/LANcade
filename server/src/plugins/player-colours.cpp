#include "plugins/player-colours.hpp"

#include <algorithm>
#include <array>
#include <cstddef>
#include <iterator>
#include <string>
#include <utility>
#include <vector>

namespace lancade {
namespace {

/**
 * @brief The colour for a newcomer: the first nobody has, or else the first of those fewest
 * have.
 * @param taken The colours given out so far.
 * @return The colour.
 */
std::size_t next_colour(const PlayerColourMap& taken) {
  std::array<std::size_t, kPlayerColourCount> counts{};
  for (const auto& [id, colour] : taken) {
    ++counts.at(colour);
  }
  return static_cast<std::size_t>(std::distance(counts.begin(), std::ranges::min_element(counts)));
}

}  // namespace

const PlayerColourMap& PlayerColours::update(const std::vector<std::string>& player_ids) {
  PlayerColourMap kept;
  for (const std::string& id : player_ids) {
    if (const auto found = colours_.find(id); found != colours_.end()) {
      kept[id] = found->second;
    }
  }
  for (const std::string& id : player_ids) {
    if (kept.count(id) == 0) {
      kept[id] = next_colour(kept);
    }
  }
  colours_ = std::move(kept);
  return colours_;
}

void PlayerColours::clear() { colours_.clear(); }

}  // namespace lancade
