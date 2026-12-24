// Who may join the current game, and who is ejected from it.
#pragma once

#include <cstddef>
#include <functional>
#include <optional>
#include <string>
#include <vector>

#include "plugins/medal-recorder.hpp"
#include "plugins/presence.hpp"
#include "plugins/types.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"

namespace lancade {

/// A join request whose name has already been checked.
struct JoinRequest {
  std::string name;
  /// The ID the player's device already holds, if any.
  std::optional<std::string> player_id = std::nullopt;
};

/// The outcome of a join request: the player, or why they couldn't join.
struct JoinOutcome {
  bool ok = true;
  /// The player's ID; set when `ok`.
  std::string player_id;
  /// Their name; set when `ok`.
  std::string name;
  /// Whether they wait for the round to end before they join the game.
  bool waiting = false;
  /// Why not, such as `name_taken` or `game_full`; set when not `ok`.
  std::string error;
};

/// The outcome of an ejection: done, or why not.
struct EjectOutcome {
  bool ok = true;
  /// `player_not_found` or `not_ejectable_now`; set when not `ok`.
  std::string error;
};

/**
 * @brief Whether a game can be played with this many players.
 * @param count How many players.
 * @param min_players The fewest the game needs.
 * @return True when there are enough.
 */
[[nodiscard]] bool has_enough_players(std::size_t count, std::size_t min_players);

/// Who may join the current game, who is waiting to, and who the Game Master may eject from it.
/// Someone who joins while a round is being played becomes a waiting player, and joins the game
/// once it leaves the playing stage, so no game ever has to deal with a player arriving mid-round.
class WaitingPlayers {
 public:
  /**
   * @brief Joining and ejecting for a session. Everything given must outlive it.
   * @param player_store The players.
   * @param presence Who is inactive or offline, which decides who may be ejected mid-game.
   * @param medal_recorder Where a renamed player's medals move with them, and which names
   * nobody may change to because someone has medals under them.
   * @param on_change Called when the players change outside the game.
   */
  WaitingPlayers(PlayerStore& player_store, const Presence& presence, MedalRecorder& medal_recorder,
                 std::function<void()> on_change);

  /**
   * @brief Joins a player, or puts them on the waiting list while a round is being played. A
   * device's ID is kept only if it belongs to a current or waiting player; anyone else gets a
   * new one.
   * @param game The current game.
   * @param request The checked name, and the device's ID.
   * @param max_players The most players the game takes, counting waiting players; nullopt for
   * no limit.
   * @return The player and whether they wait, or `name_taken`, `game_full` or the game's own
   * refusal.
   */
  JoinOutcome join(Game& game, const JoinRequest& request, std::optional<std::size_t> max_players);

  /**
   * @brief Joins every waiting player to the game, unless a round is still being played. Call
   * it whenever the game changes; it does nothing otherwise.
   * @param game The current game.
   */
  void admit(Game& game);

  /**
   * @brief Ejects a current or waiting player. A waiting player can always be ejected. A current
   * player can be ejected by anyone in the lobby or once the game is complete; while a round is
   * being played, only if they are inactive; and between rounds, only if they are offline. A
   * current player leaves the player store first, and then the game is told, so it sees only the
   * players who remain. If that leaves a game that is underway with too few players, the game
   * ends and goes back to the lobby. Waiting players count if the ejection ends the round, since
   * they join before the next one.
   * @param game The current game.
   * @param player_id The player.
   * @param min_players The fewest players the game needs.
   * @return Done, or `player_not_found` or `not_ejectable_now`.
   */
  EjectOutcome eject(Game& game, const std::string& player_id, std::size_t min_players);

  /**
   * @brief The last player ejected while the game was underway, until the game's stage next
   * changes.
   * @param game The current game.
   * @return Who was ejected and what that ended, or nullopt.
   */
  [[nodiscard]] std::optional<EjectionNotice> ejection(const Game& game);

  /**
   * @brief The waiting players.
   * @return Them, sorted by name as Node's `localeCompare` sorts them.
   */
  [[nodiscard]] std::vector<PlayerInfo> list() const;

  /// @brief Forgets every waiting player and the last ejection, as when the session resets.
  void clear();

 private:
  /// The last ejection while the game was underway, and the game and stage it belongs to.
  struct LastEjection {
    EjectionNotice notice;
    const Game* game = nullptr;
    LifecycleStage stage = LifecycleStage::lobby;
  };

  /**
   * @brief Whether anyone else, current or waiting, already has a name, in any case.
   * @param name The name.
   * @param player_id The asker's ID, when they are a current or waiting player.
   * @return True when it is taken.
   */
  [[nodiscard]] bool is_name_taken(const std::string& name,
                                   const std::optional<std::string>& player_id) const;

  /**
   * @brief Finds a waiting player.
   * @param player_id Their ID.
   * @return Them, or the waiting list's end.
   */
  std::vector<PlayerInfo>::iterator find_waiting(const std::string& player_id);

  /**
   * @brief Joins a player into the game itself.
   * @param game The game.
   * @param name The name.
   * @param player_id The player's ID.
   * @return The player, or the game's refusal.
   */
  static JoinOutcome join_game(Game& game, const std::string& name, const std::string& player_id);

  /**
   * @brief Joins a current or waiting player again, perhaps under a new name, which is refused
   * when someone has medals under it, unless it's only their own name in another case. Their
   * medals move with them to a new name.
   * @param game The game.
   * @param player_id Their ID.
   * @param is_player Whether they are a current player rather than waiting.
   * @param name The name.
   * @return The player and whether they wait, or why not.
   */
  JoinOutcome rejoin(Game& game, const std::string& player_id, bool is_player,
                     const std::string& name);

  /**
   * @brief Whether a current player may be ejected at a stage of the game.
   * @param stage The stage.
   * @param player_id The player.
   * @return True when the Game Master may eject them now.
   */
  [[nodiscard]] bool may_eject(LifecycleStage stage, const std::string& player_id) const;

  /**
   * @brief Takes an ejected player out of a game that is underway, ending the game when too
   * few players are left to carry on. Waiting players count only if the round has ended, as
   * they join before the next one; when even they wouldn't make up the numbers, the game just
   * ends, without first being told the player left.
   * @param game The game.
   * @param player_id The player, already out of the player store.
   * @param min_players The fewest players the game needs.
   * @return What the ejection ended, if anything.
   */
  std::optional<EjectionEnded> remove_from_game(Game& game, const std::string& player_id,
                                                std::size_t min_players);

  PlayerStore* player_store_;
  const Presence* presence_;
  MedalRecorder* medal_recorder_;
  std::function<void()> on_change_;
  /// The waiting players, in the order they joined.
  std::vector<PlayerInfo> waiting_;
  std::optional<LastEjection> last_ejection_;
};

}  // namespace lancade
