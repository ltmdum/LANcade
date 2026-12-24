// Everyone who has joined the game, shared by the server and the current game.
#pragma once

#include <functional>
#include <map>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "shared/types.hpp"

namespace lancade {

/// Who joins: a name, and the player's ID when they have joined before.
struct JoinPlayerPayload {
  /// The name, which the route has already checked and trimmed.
  std::string name;
  /// An existing player's ID to rename, or the ID the server gives a new player. The server
  /// never passes on one a device made up.
  std::optional<std::string> player_id = std::nullopt;
};

/// The outcome of joining: the player, or why they couldn't join.
struct JoinPlayerResult {
  bool ok = true;
  /// The player's ID; set when `ok`.
  std::string player_id;
  /// The player's name; set when `ok`.
  std::string name;
  /// Why not, such as `name_taken`; set when not `ok`.
  std::string error;
};

/**
 * @brief Whether two names are the same in any case, as Node compares them with `toLowerCase`
 * (ASCII letters only are matched across case).
 * @param a A name.
 * @param b Another.
 * @return True when they are.
 */
[[nodiscard]] bool same_name(std::string_view a, std::string_view b);

/**
 * @brief Sorts players by name as Node's `localeCompare` sorts them, keeping those of equal name
 * in their order.
 * @param players The players.
 */
void sort_by_name(std::vector<PlayerInfo>& players);

/**
 * @brief Makes a new random player ID, from the operating system's secure random source.
 * @return 16 lower-case hex digits.
 */
[[nodiscard]] std::string create_player_id();

/// The players who have joined, by ID, and the names of those removed, so a round's results can
/// still name them.
class PlayerStore {
 public:
  /**
   * @brief The players, sorted by name as Node's `localeCompare` sorts them.
   * @return Each player's ID and name.
   */
  [[nodiscard]] std::vector<PlayerInfo> list_players() const;

  /**
   * @brief A player's name, or a removed player's last name.
   * @param player_id The player's ID.
   * @return The name, or `Unknown`.
   */
  [[nodiscard]] std::string get_player_name(std::string_view player_id) const;

  /**
   * @brief Whether a player is in the store.
   * @param player_id The player's ID.
   * @return True when they are.
   */
  [[nodiscard]] bool has_player(std::string_view player_id) const;

  /**
   * @brief Every player's ID.
   * @return Them, in the order the players joined.
   */
  [[nodiscard]] std::vector<std::string> get_player_ids() const;

  /**
   * @brief Adds a player, or renames one already here. The name, trimmed, must not be empty,
   * and no other player may have it in any case (ASCII letters only are matched across case).
   * @param payload The name, and the ID.
   * @return The player, or `name_required` or `name_taken`.
   */
  JoinPlayerResult join_player(const JoinPlayerPayload& payload);

  /**
   * @brief Removes a player, remembering their name.
   * @param player_id The player's ID.
   * @return True when a player was removed.
   */
  bool remove_player(std::string_view player_id);

  /// Forgets every player, and removed players' names, as when the session resets.
  void clear();

 private:
  /// A player who has joined.
  struct Player {
    std::string id;
    std::string name;
  };

  /**
   * @brief Finds a player.
   * @param player_id The player's ID.
   * @return The player, or null.
   */
  [[nodiscard]] const Player* find(std::string_view player_id) const;

  /// The players, in the order they joined.
  std::vector<Player> players_;
  /// Removed players' names, by ID.
  std::map<std::string, std::string, std::less<>> removed_names_;
};

}  // namespace lancade
