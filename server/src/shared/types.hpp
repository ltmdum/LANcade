// The C++ copies of shared/src/types.ts: the types game states are built from. A type only
// one game uses lives beside that game instead.
#pragma once

#include <cstdint>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <vector>

namespace lancade {

/// `PlayerInfo`: a player as every game's state lists them.
struct PlayerInfo {
  std::string id;
  std::string name;
};

/// `GameInfo`: a game the Game Master can choose.
struct GameInfo {
  std::string id;
  std::string name;
};

/// `GameAbout`: what hosts and players are told about a game before they play it, in the
/// lobby's game cards, the How to play sheet and the app's home screen.
struct GameAbout {
  /// Its name on its own, without the family (such as "Multicat").
  std::string short_name;
  /// The family of games it belongs to (such as "Category Clash"), if any.
  std::optional<std::string> family = std::nullopt;
  /// One line saying what the game is.
  std::string tagline;
  /// Three short lines on how to play.
  std::vector<std::string> how_to_play;
  /// A line icon: an SVG drawn with `currentColor`, so screens can colour it.
  std::string icon;
  /// A short portrait video of the game being played, if there is one.
  std::optional<std::string> video_url = std::nullopt;
  /// Whether the game awards medals.
  bool medals = false;
};

/// `LifecycleStage`: where the current game is in its run, in terms every game shares. Each
/// game maps its own phases onto one; host code reads only the stage.
enum class LifecycleStage : std::uint8_t { lobby, playing, between_rounds, complete };

/**
 * @brief Writes a player as JSON.
 * @param json Where.
 * @param player The player.
 */
void to_json(nlohmann::ordered_json& json, const PlayerInfo& player);

/**
 * @brief Writes a game as JSON.
 * @param json Where.
 * @param game The game.
 */
void to_json(nlohmann::ordered_json& json, const GameInfo& game);

/**
 * @brief Writes a lifecycle stage as JSON: `lobby`, `playing`, `between-rounds` or `complete`.
 * @param json Where.
 * @param stage The stage.
 */
void to_json(nlohmann::ordered_json& json, LifecycleStage stage);

}  // namespace lancade
