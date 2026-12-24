#include "shared/olympics.hpp"

#include <cstddef>
#include <nlohmann/json.hpp>
#include <string>
#include <vector>

#include "shared/utils/json-object.hpp"

namespace lancade {
namespace {

/**
 * @brief Gives each player in a group one medal.
 * @param tally Where, adding anyone not in it yet.
 * @param group The players.
 * @param medal Which medal.
 */
void award(MedalTally& tally, const std::vector<std::string>& group, int MedalCounts::*medal) {
  for (const std::string& name : group) {
    MedalCounts& counts = tally[name];
    ++(counts.*medal);
    ++counts.total;
  }
}

}  // namespace

void to_json(nlohmann::ordered_json& json, const MedalCounts& counts) {
  json = json_object({{"gold", counts.gold},
                      {"silver", counts.silver},
                      {"bronze", counts.bronze},
                      {"total", counts.total}});
}

MedalTally award_medals(const std::vector<std::vector<std::string>>& podium,
                        std::size_t player_count) {
  MedalTally tally;
  if (podium.empty()) {
    return tally;
  }
  award(tally, podium[0], &MedalCounts::gold);
  const std::size_t golds = podium[0].size();
  const bool has_silver_group = podium.size() > 1;
  const bool has_bronze_group = podium.size() > 2;
  if (golds >= 3) {
    return tally;
  }
  if (golds == 2) {
    // Silver is skipped: the next group wins bronze.
    if (player_count >= 3 && has_silver_group) {
      award(tally, podium[1], &MedalCounts::bronze);
    }
    return tally;
  }
  if (player_count >= 2 && has_silver_group) {
    award(tally, podium[1], &MedalCounts::silver);
    // A tie for silver leaves no bronze.
    if (podium[1].size() < 2 && player_count >= 3 && has_bronze_group) {
      award(tally, podium[2], &MedalCounts::bronze);
    }
  }
  return tally;
}

}  // namespace lancade
