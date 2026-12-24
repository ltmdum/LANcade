// The C++ copies of shared/src/olympics.ts: the medals a session awards.
#pragma once

#include <nlohmann/json.hpp>
#include <string>

namespace lancade {

/// `MedalCounts`: one player's medals.
struct MedalCounts {
  int gold = 0;
  int silver = 0;
  int bronze = 0;
  int total = 0;
};

/// `MedalTally`: each player's medals, by name, in the order the names were added, as a
/// JavaScript object keeps them.
using MedalTally = nlohmann::ordered_map<std::string, MedalCounts>;

/**
 * @brief Writes a player's medals as JSON.
 * @param json Where.
 * @param counts The medals.
 */
void to_json(nlohmann::ordered_json& json, const MedalCounts& counts);

}  // namespace lancade
