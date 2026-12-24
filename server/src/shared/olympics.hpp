// The C++ copies of shared/src/olympics.ts: the medals a session awards.
#pragma once

#include <cstddef>
#include <nlohmann/json.hpp>
#include <string>
#include <utility>
#include <vector>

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

/**
 * @brief Awards medals from a podium, by Olympic tie rules: two tied for gold means no silver,
 * three means no silver or bronze, and two tied for silver means no bronze. Fewer than two
 * players win no silver, and fewer than three no bronze. `shared/medal-cases.json` holds the
 * cases both servers check.
 * @param podium The names in first, second and third place, each place a group of tied players.
 * @param player_count How many players played.
 * @return Each winner's medals, in the order they were awarded.
 */
[[nodiscard]] MedalTally award_medals(const std::vector<std::vector<std::string>>& podium,
                                      std::size_t player_count);

/// Each player's name and score, as a game ranks them for the podium.
using PodiumScores = std::vector<std::pair<std::string, double>>;

/**
 * @brief The podium from each player's score: `buildPodiumFromScores` (its `playerCount` is the
 * number of scores). Tied scores share a place.
 * @param scored Each player's name and score.
 * @return The names in first, second and third place, highest score first, each place a group of
 * tied players in the order given; fewer places for fewer different scores.
 */
[[nodiscard]] std::vector<std::vector<std::string>> build_podium_from_scores(PodiumScores scored);

}  // namespace lancade
