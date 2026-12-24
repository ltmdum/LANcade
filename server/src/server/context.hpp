// Everything a running server holds.
#pragma once

#include <functional>
#include <string>

#include "http/file-source.hpp"
#include "plugins/registry.hpp"
#include "plugins/types.hpp"
#include "server/log.hpp"
#include "server/settings.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/stores/session-store.hpp"
#include "shared/utils/clock.hpp"
#include "shared/utils/random.hpp"
#include "shared/utils/word-list.hpp"

namespace lancade {

/// Everything a running server holds: its settings, clock, keys, files, games, session and word
/// lists. A route reaches the registry, the players and the session through it.
class ServerContext {
 public:
  /**
   * @brief A fresh session, with new access keys, offering the games its config enables.
   * @param settings The server's settings.
   * @param clock Where the server reads the time and sets timers. It must outlive the context.
   * @param log Where a warning about the config goes.
   * @throws std::runtime_error When the config is bad.
   */
  ServerContext(ServerSettings settings, Clock& clock, const Log& log);

  /**
   * @brief The server's settings.
   * @return Them.
   */
  [[nodiscard]] const ServerSettings& settings() const;

  /**
   * @brief Where the server, games and plugins read the time and set timers.
   * @return The clock.
   */
  [[nodiscard]] Clock& clock() const;

  /**
   * @brief The key in the player link, the same for the life of the server.
   * @return It.
   */
  [[nodiscard]] const std::string& player_key() const;

  /**
   * @brief The key in the Game Master link.
   * @return It.
   */
  [[nodiscard]] const std::string& game_master_key() const;

  /**
   * @brief Where every file is read.
   * @return The file source.
   */
  [[nodiscard]] const http::FileSource& files() const;

  /**
   * @brief The games this server offers.
   * @return The registry.
   */
  [[nodiscard]] const GameRegistry& registry() const;

  /**
   * @brief Everyone who has joined.
   * @return The player store.
   */
  [[nodiscard]] PlayerStore& player_store();

  /**
   * @brief What the session remembers between games.
   * @return The session.
   */
  [[nodiscard]] Session& session();

  /**
   * @brief What a game this server creates reaches: its clock, random source, players,
   * session, word lists and `CLIENT_GRACE_MS`.
   * @param on_state_change What the game calls when its state changes.
   * @return The context. This server's context must outlive it.
   */
  [[nodiscard]] GameContext game_context(std::function<void()> on_state_change);

 private:
  ServerSettings settings_;
  Clock* clock_;
  std::string player_key_;
  std::string game_master_key_;
  http::DiskFiles files_;
  GameRegistry registry_;
  RealRandom random_;
  PlayerStore player_store_;
  Session session_;
  WordLists word_lists_;
};

}  // namespace lancade
