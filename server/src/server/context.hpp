// Everything a running server holds.
#pragma once

#include <functional>
#include <list>
#include <memory>
#include <optional>
#include <string>

#include "http/event-stream.hpp"
#include "http/file-source.hpp"
#include "plugins/empty-session-reset.hpp"
#include "plugins/game-master-role.hpp"
#include "plugins/medal-recorder.hpp"
#include "plugins/player-colours.hpp"
#include "plugins/presence.hpp"
#include "plugins/registry.hpp"
#include "plugins/types.hpp"
#include "plugins/waiting-players.hpp"
#include "server/log.hpp"
#include "server/settings.hpp"
#include "shared/countdown.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/stores/session-store.hpp"
#include "shared/utils/clock.hpp"
#include "shared/utils/connection-tracker.hpp"
#include "shared/utils/random.hpp"
#include "shared/utils/rate-limiter.hpp"
#include "shared/utils/word-list.hpp"

namespace lancade {

/// The game being played, and its pre-round countdown.
struct CurrentGame {
  /// The chosen game's id.
  std::string selected_id;
  /// The chosen game. A running server always has one.
  std::unique_ptr<Game> instance;
  /// The pre-round countdown, while one runs.
  std::optional<StartPending> pending_start;
  /// Starts the round once the countdown ends.
  Timer pending_start_timer;
};

/// An open event stream, and the device and page it belongs to.
struct EventStreamClient {
  http::EventStream stream;
  /// The device's address.
  std::string ip;
  /// The Game Master page's id while the stream holds the Game Master's live connection (only
  /// one does); nullopt for a player's, or once another took the connection over.
  std::optional<std::string> game_master_page;
};

/// Everything a running server holds: its settings, clock, keys, files, games, session and word
/// lists. A route reaches the registry, the players, the current game and the session through it.
class ServerContext {
 public:
  /**
   * @brief A fresh session on the default game, with new access keys, offering the games its
   * config enables.
   * @param settings The server's settings.
   * @param clock Where the server reads the time and sets timers. It must outlive the context.
   * @param log Where log messages go.
   * @throws std::runtime_error When the config is bad, or names no game this build has.
   */
  ServerContext(ServerSettings settings, Clock& clock, const Log& log);

  ~ServerContext() = default;

  // Its parts refer to each other, so it stays where it was built.
  ServerContext(const ServerContext&) = delete;
  ServerContext& operator=(const ServerContext&) = delete;
  ServerContext(ServerContext&&) = delete;
  ServerContext& operator=(ServerContext&&) = delete;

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
   * @brief Where log messages go.
   * @return The log.
   */
  [[nodiscard]] const Log& log() const;

  /**
   * @brief Counts each device's failed key checks, and refuses a device for a minute from its
   * 10th.
   * @return The limiter.
   */
  [[nodiscard]] RateLimiter& auth_rate_limiter();

  /**
   * @brief The key in the player link, the same for the life of the server.
   * @return It.
   */
  [[nodiscard]] const std::string& player_key() const;

  /**
   * @brief Who holds the Game Master role, and its key.
   * @return The role.
   */
  [[nodiscard]] const GameMasterRole& game_master_role() const;

  /**
   * @brief Who holds the Game Master role, to change it.
   * @return The role.
   */
  [[nodiscard]] GameMasterRole& game_master_role();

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
   * @brief Who is holding the game up, and whose device has gone quiet.
   * @return The presence.
   */
  [[nodiscard]] Presence& presence();

  /**
   * @brief Where each finished game's medals are added to the session's tally.
   * @return The recorder.
   */
  [[nodiscard]] MedalRecorder& medal_recorder();

  /**
   * @brief Each player's colour.
   * @return The colours.
   */
  [[nodiscard]] PlayerColours& player_colours();

  /**
   * @brief Who may join the game, and who is ejected from it.
   * @return The waiting players.
   */
  [[nodiscard]] WaitingPlayers& waiting_players();

  /**
   * @brief Resets the session once nobody has been connected for a while.
   * @return It, or null when sessions don't reset: unless the first player becomes Game Master.
   */
  [[nodiscard]] EmptySessionReset* empty_session_reset();

  /**
   * @brief The game being played, and its countdown.
   * @return It.
   */
  [[nodiscard]] CurrentGame& current_game();

  /**
   * @brief The game being played.
   * @return It.
   */
  [[nodiscard]] Game& game() const;

  /**
   * @brief The definition of the game being played.
   * @return It, or null when the registry doesn't know the game.
   */
  [[nodiscard]] const GameDefinition* selected_game() const;

  /**
   * @brief The session's id, which changes when the session resets, so a device can tell a
   * fresh session from being ejected.
   * @return It.
   */
  [[nodiscard]] const std::string& session_id() const;

  /// @brief Gives the session a new id, as when it resets.
  void renew_session_id();

  /**
   * @brief Every open event stream.
   * @return Them.
   */
  [[nodiscard]] std::list<EventStreamClient>& event_streams();

  /**
   * @brief Counts the open event streams per device and in all, to cap them.
   * @return It.
   */
  [[nodiscard]] ConnectionTracker& event_stream_tracker();

  /**
   * @brief The take-over state last broadcast, as JSON text, so the sweep broadcasts only when
   * it changes.
   * @return It.
   */
  [[nodiscard]] std::string& last_takeover();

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
  Log log_;
  RateLimiter auth_rate_limiter_;
  std::string player_key_;
  GameMasterRole game_master_role_;
  http::DiskFiles files_;
  GameRegistry registry_;
  RealRandom random_;
  PlayerStore player_store_;
  Session session_;
  WordLists word_lists_;
  Presence presence_;
  MedalRecorder medal_recorder_;
  PlayerColours player_colours_;
  WaitingPlayers waiting_players_;
  std::optional<EmptySessionReset> empty_session_reset_;
  std::string session_id_;
  ConnectionTracker event_stream_tracker_;
  std::list<EventStreamClient> event_streams_;
  std::string last_takeover_;
  /// Last, so the game goes before everything it reaches.
  CurrentGame current_game_;
};

}  // namespace lancade
