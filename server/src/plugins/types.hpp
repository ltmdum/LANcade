// The contract between the server and its games: lancade::Game, what each game is given when
// it's created (GameContext), and what the server knows about it (GameDefinition). This
// Doxygen is the contract's reference; CONTRIBUTING.md's Adding a game walks through it.
#pragma once

#include <chrono>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <memory>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <vector>

#include "shared/api.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/stores/session-store.hpp"
#include "shared/types.hpp"
#include "shared/utils/clock.hpp"
#include "shared/utils/random.hpp"
#include "shared/utils/word-list.hpp"

namespace lancade {

/// What starting a round says: whether it started, and for some games its round and letter.
/// The host doesn't read it.
struct StartRoundResult {
  bool ok = true;
  /// The round's ID, for games whose rounds have one.
  std::optional<std::int64_t> round_id = std::nullopt;
  /// Alphabet Race: the round's letter.
  std::optional<std::string> letter = std::nullopt;
};

/// A finished game's podium, from which the host awards medals.
struct OlympicsResult {
  /// The names in first, second and third place, each place a group of tied players. Only
  /// players who scored (for 5 Letter Word, who solved it) are on it.
  std::vector<std::vector<std::string>> podium;
  /// How many players played.
  std::size_t player_count = 0;
};

/// What a game reaches, given when it's created: the server's own parts on a server, stubs in
/// a unit test. Everything it refers to outlives the game.
class GameContext {
 public:
  /**
   * @brief A context.
   * @param clock Where the game reads the time and sets timers; never the system clock.
   * @param random Where the game gets random numbers; never `<random>` or `std::shuffle`.
   * @param player_store Everyone who has joined; the host adds and removes players through the
   * game, and the game reads them here.
   * @param session What the session remembers between games: medals, No repeat words, and the
   * game's own lists.
   * @param word_lists The word lists.
   * @param client_grace How long timed games wait for late finishes (`CLIENT_GRACE_MS`).
   * @param on_state_change What the game calls whenever its state changes, so the host sends
   * everyone the new state.
   */
  GameContext(Clock& clock, Random& random, PlayerStore& player_store, Session& session,
              WordLists& word_lists, std::chrono::milliseconds client_grace,
              std::function<void()> on_state_change);

  /**
   * @brief Where the game reads the time and sets timers. A timer is cancelled when its handle
   * is destroyed, so a game keeps its timers' handles as members.
   * @return The clock.
   */
  [[nodiscard]] Clock& clock() const;

  /**
   * @brief Where the game gets random numbers.
   * @return The random source.
   */
  [[nodiscard]] Random& random() const;

  /**
   * @brief Everyone who has joined.
   * @return The player store.
   */
  [[nodiscard]] PlayerStore& player_store() const;

  /**
   * @brief What the session remembers between games.
   * @return The session.
   */
  [[nodiscard]] Session& session() const;

  /**
   * @brief The word lists.
   * @return Them.
   */
  [[nodiscard]] WordLists& word_lists() const;

  /**
   * @brief How long timed games wait for late finishes.
   * @return The grace period.
   */
  [[nodiscard]] std::chrono::milliseconds client_grace() const;

  /// Tells the host the game's state has changed, so it sends everyone the new state.
  void on_state_change() const;

 private:
  Clock* clock_;
  Random* random_;
  PlayerStore* player_store_;
  Session* session_;
  WordLists* word_lists_;
  std::chrono::milliseconds client_grace_;
  std::function<void()> on_state_change_;
};

/// A game: what the server calls, and all it calls. It keeps `BaseGame`'s method names in
/// `snake_case`. The required methods are pure virtual. `submit_word` and `submit_votes`
/// refuse with `not_supported` unless overridden. Every other method is optional: the default
/// returns nullopt, meaning the game doesn't have it, and the host answers as Node does when a
/// game lacks it. The destructor replaces `dispose`: timers cancel as their handles go.
class Game {
 public:
  Game() = default;
  Game(const Game&) = delete;
  Game& operator=(const Game&) = delete;
  Game(Game&&) = delete;
  Game& operator=(Game&&) = delete;
  virtual ~Game() = default;

  /**
   * @brief The game's state, for sending to every device: a typed struct mirroring the game's
   * TypeScript `…State`, all but `game` and `games`, which the host adds with its own keys.
   * @return The state, as a JSON object.
   */
  [[nodiscard]] virtual nlohmann::ordered_json get_state() const = 0;

  /**
   * @brief Where the game is in its run, in terms every game shares. The host reads this,
   * never the game's own phases.
   * @return The stage.
   */
  [[nodiscard]] virtual LifecycleStage get_lifecycle_stage() const = 0;

  /**
   * @brief Adds a player to the game, or renames one, through the player store.
   * @param payload The name, and the player's ID.
   * @return The player, or why not.
   */
  virtual JoinPlayerResult join_player(const JoinPlayerPayload& payload) = 0;

  /**
   * @brief The players the game can't move on without right now: those who still have to act
   * before the current step can end. Leave out anyone a timer will move past, and anyone whose
   * waiting is part of play. The host marks a player inactive once the game has waited on them
   * for a while, and only then lets the Game Master eject them mid-round.
   * @return Their IDs; empty when the game waits on nobody.
   */
  [[nodiscard]] virtual std::vector<std::string> get_waiting_on() const = 0;

  /**
   * @brief Takes an ejected player out of the game. The host has already removed them from the
   * player store. Drop every trace of them that would otherwise show as "Unknown", such as
   * their score; during a round, carry on without them, or end the round if the game can't.
   * @param player_id The player's ID.
   * @return True only if ejecting them ended the round early, with no points.
   */
  virtual bool remove_player(const std::string& player_id) = 0;

  /**
   * @brief Starts a round.
   * @param duration How long it lasts, for timed games.
   * @return Whether it started.
   */
  virtual StartRoundResult start_round(std::chrono::milliseconds duration) = 0;

  /**
   * @brief A word, or a command word such as `READY` or `REVEAL`, during play.
   * @param player_id Who sent it.
   * @param word The word, checked and trimmed by the route.
   * @param category Multicat: the category it's for.
   * @return Accepted, or why not; `not_supported` unless overridden.
   */
  virtual WordReply submit_word(const std::string& player_id, const std::string& word,
                                const std::optional<std::string>& category);

  /**
   * @brief A player's votes.
   * @param player_id Who voted.
   * @param votes The ballot, unchecked: the game checks it.
   * @return Done, or why not; `not_supported` unless overridden.
   */
  virtual GameReply submit_votes(const std::string& player_id, const nlohmann::ordered_json& votes);

  /**
   * @brief Optional: a player has finished a timed round.
   * @param player_id Who.
   * @param round_id The round they finished.
   * @return Done or why not, or nullopt when the game doesn't have this.
   */
  virtual std::optional<GameReply> finish_round(const std::string& player_id,
                                                std::int64_t round_id);

  /**
   * @brief Optional: the Game Master chooses a category.
   * @param category The category.
   * @return The category or why not, or nullopt when the game doesn't have this.
   */
  virtual std::optional<CategoryReply> select_category(const std::string& category);

  /**
   * @brief Optional: the Game Master asks for a random category.
   * @return The category or why not, or nullopt when the game doesn't have this.
   */
  virtual std::optional<CategoryReply> select_random_category();

  /**
   * @brief Optional: the Game Master chooses several categories.
   * @param categories The categories.
   * @return The categories or why not, or nullopt when the game doesn't have this.
   */
  virtual std::optional<CategoriesReply> select_categories(
      const std::vector<std::string>& categories);

  /**
   * @brief Optional: the Game Master asks for random categories.
   * @param count How many, when the request gives a number.
   * @return The categories or why not, or nullopt when the game doesn't have this.
   */
  virtual std::optional<CategoriesReply> select_random_categories(std::optional<double> count);

  /**
   * @brief Optional: the Game Master adds a custom category, which lasts the session.
   * @param category The category, checked and trimmed by the route.
   * @return The category or why not, or nullopt when the game doesn't have this.
   */
  virtual std::optional<CategoryReply> add_category(const std::string& category);

  /**
   * @brief Optional: the Game Master ends the game early.
   * @return Done or why not, or nullopt when the game doesn't have this.
   */
  virtual std::optional<GameReply> end_game();

  /**
   * @brief Optional: a game's own action from a player, such as `{"type":"place"}`.
   * @param player_id Who.
   * @param action The action, unchecked: the game checks it.
   * @return Done (with any fields the game adds) or why not, or nullopt when the game doesn't
   * have this.
   */
  virtual std::optional<GameReply> handle_action(const std::string& player_id,
                                                 const nlohmann::ordered_json& action);

  /**
   * @brief Optional: the Game Master changes the game's own settings.
   * @param settings The settings, unchecked: the game checks them.
   * @return Done or why not, or nullopt when the game doesn't have this.
   */
  virtual std::optional<GameReply> update_settings(const nlohmann::ordered_json& settings);

  /**
   * @brief Optional: the podium, once the game has finished.
   * @return It, or nullopt before then or when the game awards no medals.
   */
  [[nodiscard]] virtual std::optional<OlympicsResult> get_olympics_result() const;
};

/// What the server knows about a game: a constant beside it, in its `plugin.hpp`, listed in
/// `plugins/games.cpp`.
struct GameDefinition {
  /// Its id, used in the config and the API, such as `telepathy`.
  std::string id;
  /// Its name, such as `Category Clash: Quick Fire`.
  std::string name;
  /// What hosts and players are told about it before they play it.
  GameAbout about;
  /// The fewest players it can be played with: the host won't start a round with fewer, and
  /// ends the game if an ejection leaves fewer.
  std::size_t min_players = 1;
  /// The most players it takes, counting waiting players; nullopt for no limit.
  std::optional<std::size_t> max_players = std::nullopt;
  /// The pre-round 3-2-1-GO countdown before the round clock starts; 0 starts at once.
  std::chrono::milliseconds start_countdown{};
  /// Creates the game, when a session starts on it and whenever the Game Master chooses it:
  /// `create_game<TheGame>`.
  std::unique_ptr<Game> (*create)(const GameContext& context) = nullptr;
};

/**
 * @brief A game's `GameDefinition::create`: makes one, given its context.
 * @tparam TheGame The game's class, built from a `GameContext`.
 * @param context What the game reaches.
 * @return The game.
 */
template <typename TheGame>
[[nodiscard]] std::unique_ptr<Game> create_game(const GameContext& context) {
  return std::make_unique<TheGame>(context);
}

}  // namespace lancade
