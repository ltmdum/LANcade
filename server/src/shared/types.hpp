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

/// `CategorySettings['categoryMode']`: whether a game plays one category a round or several.
enum class CategoryMode : std::uint8_t { single, multi };

// How a game chooses categories, as JSON: `single` or `multi`.
NLOHMANN_JSON_SERIALIZE_ENUM(CategoryMode,
                             {{CategoryMode::single, "single"}, {CategoryMode::multi, "multi"}})

/// `CategorySettings`: the categories a game offers, and the one chosen.
struct CategorySettings {
  std::vector<std::string> categories;
  std::string selected_category;
  /// The categories chosen, for a game that plays several a round.
  std::optional<std::vector<std::string>> selected_categories = std::nullopt;
  /// How the game chooses; nullopt for a game that chooses one.
  std::optional<CategoryMode> category_mode = std::nullopt;
};

/// What ejecting someone while the game was underway ended (`EjectionNotice['ended']`).
enum class EjectionEnded : std::uint8_t { round, game };

// What an ejection ended, as JSON: `round` or `game`.
NLOHMANN_JSON_SERIALIZE_ENUM(EjectionEnded,
                             {{EjectionEnded::round, "round"}, {EjectionEnded::game, "game"}})

/// `EjectionNotice`: who was ejected while the game was underway, for everyone to see.
struct EjectionNotice {
  std::string name;
  /// What ejecting them ended: the round, the whole game (too few players left), or neither.
  std::optional<EjectionEnded> ended = std::nullopt;
};

/// `GameMasterTakeoverState['request']`: a request to take over, waiting for the Game Master's
/// answer until `ends_at`.
struct PendingTakeover {
  std::string player_id;
  std::string name;
  std::int64_t ends_at = 0;
};

/// `GameMasterTakeoverState`: whether players may take over as Game Master.
struct GameMasterTakeoverState {
  /// Whether a current player may ask to take over now.
  bool available = false;
  /// Whether no Game Master has connected yet, so whoever asks becomes Game Master at once.
  bool no_game_master_yet = true;
  /// The first request, waiting for the Game Master's answer; written as `null` when none.
  std::optional<PendingTakeover> request = std::nullopt;
};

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

// A lifecycle stage as JSON: `lobby`, `playing`, `between-rounds` or `complete`.
NLOHMANN_JSON_SERIALIZE_ENUM(LifecycleStage, {{LifecycleStage::lobby, "lobby"},
                                              {LifecycleStage::playing, "playing"},
                                              {LifecycleStage::between_rounds, "between-rounds"},
                                              {LifecycleStage::complete, "complete"}})

/**
 * @brief Writes category settings as JSON.
 * @param json Where.
 * @param settings The settings.
 */
void to_json(nlohmann::ordered_json& json, const CategorySettings& settings);

/**
 * @brief Writes an ejection notice as JSON, its `ended` as `round`, `game` or `null`.
 * @param json Where.
 * @param notice The notice.
 */
void to_json(nlohmann::ordered_json& json, const EjectionNotice& notice);

/**
 * @brief Writes a request to take over as JSON.
 * @param json Where.
 * @param request The request.
 */
void to_json(nlohmann::ordered_json& json, const PendingTakeover& request);

/**
 * @brief Writes the take-over state as JSON.
 * @param json Where.
 * @param state The state.
 */
void to_json(nlohmann::ordered_json& json, const GameMasterTakeoverState& state);

/// `LetterStatus`: how a letter of a 5 Letter Word guess scored: in its place, elsewhere in the
/// secret word, or not in it.
enum class LetterStatus : std::uint8_t { correct, present, absent };

// A letter's status as JSON: `correct`, `present` or `absent`.
NLOHMANN_JSON_SERIALIZE_ENUM(LetterStatus, {{LetterStatus::correct, "correct"},
                                            {LetterStatus::present, "present"},
                                            {LetterStatus::absent, "absent"}})

/// `GuessResult`: how a 5 Letter Word guess scored against the secret word.
struct GuessResult {
  /// Each letter's status, in the guess's order.
  std::vector<LetterStatus> letters;
  int correct_count = 0;
  int present_count = 0;
};

/**
 * @brief Writes a guess's score as JSON.
 * @param json Where.
 * @param result The score.
 */
void to_json(nlohmann::ordered_json& json, const GuessResult& result);

}  // namespace lancade
