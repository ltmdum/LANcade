// Each player's colour, kept while they stay.
#pragma once

#include <cstddef>
#include <nlohmann/json.hpp>
#include <string>
#include <vector>

namespace lancade {

/// How many player colours there are.
inline constexpr std::size_t kPlayerColourCount = 8;

/// Each player's colour (0 to 7), by ID, in the order the colours were given.
using PlayerColourMap = nlohmann::ordered_map<std::string, std::size_t>;

/// Gives each player a colour to show them in, kept for as long as they stay. A newcomer gets
/// the first colour nobody here has; once all are taken, the colour fewest people have. Someone
/// who leaves frees their colour.
class PlayerColours {
 public:
  /**
   * @brief Updates who is here and says everyone's colour.
   * @param player_ids Everyone here, current and waiting players, in the order they joined.
   * @return Each player's colour: those who were here first, then the newcomers.
   */
  const PlayerColourMap& update(const std::vector<std::string>& player_ids);

  /// @brief Forgets everyone's colour, as when the session resets.
  void clear();

 private:
  PlayerColourMap colours_;
};

}  // namespace lancade
