// Which games a server offers: the games it is built with, filtered by the config.
#pragma once

#include <string>
#include <string_view>
#include <vector>

#include "plugins/types.hpp"
#include "shared/types.hpp"

namespace lancade {

/// Which games one server offers: the games it is built with, in their list's order, and those
/// the config enables, in the config's order. Each server builds its own.
class GameRegistry {
 public:
  /**
   * @brief A registry of the games a server is built with, none enabled yet.
   * @param games Their definitions, in the game list's order. They must outlive the registry.
   */
  explicit GameRegistry(const std::vector<GameDefinition>& games);

  /**
   * @brief Enables the games the config names, in its order, each once. A game not yet ported
   * is known but not enabled.
   * @param ids The config's game ids.
   * @return The ids that are no game's, in the config's order.
   */
  std::vector<std::string> set_enabled_games(const std::vector<std::string>& ids);

  /**
   * @brief Every game id the server knows, ported or not, for the config's error message.
   * @return The ids, in the game list's order.
   */
  [[nodiscard]] std::vector<std::string> get_all_registered_ids() const;

  /**
   * @brief Every game that can be played, enabled or not: the catalogue.
   * @return Their definitions, in the game list's order.
   */
  [[nodiscard]] std::vector<const GameDefinition*> list_all_games() const;

  /**
   * @brief An enabled game.
   * @param id Its id.
   * @return Its definition, or null when no enabled game has the id.
   */
  [[nodiscard]] const GameDefinition* get_game(std::string_view id) const;

  /**
   * @brief The enabled games.
   * @return Their definitions, in the config's order.
   */
  [[nodiscard]] const std::vector<const GameDefinition*>& enabled_games() const;

  /**
   * @brief The enabled games, as the Game Master chooses between them.
   * @return Each one's id and name, in the config's order.
   */
  [[nodiscard]] std::vector<GameInfo> list_enabled_games() const;

  /**
   * @brief The game a fresh session starts with: the first the config enables.
   * @return Its id, or empty when no game is enabled.
   */
  [[nodiscard]] std::string get_default_game_id() const;

  /**
   * @brief Whether a game is enabled.
   * @param id Its id.
   * @return True when it is.
   */
  [[nodiscard]] bool is_enabled(std::string_view id) const;

 private:
  /// Every game in the list, ported or not.
  const std::vector<GameDefinition>* games_;
  /// The enabled games, in the config's order.
  std::vector<const GameDefinition*> enabled_;
};

}  // namespace lancade
