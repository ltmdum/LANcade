#include "server/context.hpp"

#include <chrono>
#include <functional>
#include <list>
#include <stdexcept>
#include <string>
#include <utility>

#include "http/file-source.hpp"
#include "plugins/config.hpp"
#include "plugins/empty-session-reset.hpp"
#include "plugins/game-master-role.hpp"
#include "plugins/games.hpp"
#include "plugins/medal-recorder.hpp"
#include "plugins/player-colours.hpp"
#include "plugins/presence.hpp"
#include "plugins/registry.hpp"
#include "plugins/types.hpp"
#include "plugins/waiting-players.hpp"
#include "server/current-game.hpp"
#include "server/event-stream.hpp"
#include "server/log.hpp"
#include "server/random-key.hpp"
#include "server/settings.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/stores/session-store.hpp"
#include "shared/utils/clock.hpp"
#include "shared/utils/connection-tracker.hpp"
#include "shared/utils/rate-limiter.hpp"

namespace lancade {

ServerContext::ServerContext(ServerSettings settings, Clock& clock, const Log& log)
    : settings_(std::move(settings)),
      clock_(&clock),
      log_(log),
      auth_rate_limiter_(10, std::chrono::minutes(1), clock),
      player_key_(random_key(settings_.key_length)),
      game_master_role_(
          clock, [this] { return random_key(settings_.key_length); },
          settings_.first_player_game_master, [this] { end_game_master_connection(*this); }),
      registry_(initialize_games(game_list(),
                                 load_games_config(files_, settings_.games_config_path, log))),
      word_lists_(files_, settings_.words_data_dir),
      presence_(clock),
      medal_recorder_(session_),
      waiting_players_(player_store_, presence_, medal_recorder_,
                       [this] { broadcast_state(*this); }),
      session_id_(random_key(settings_.key_length)) {
  // Until every game is ported (LANcade#89), the config may name only games this build lacks.
  if (!ensure_game(*this, registry_.get_default_game_id())) {
    throw std::runtime_error("None of the games in games.config.json is in this build yet.");
  }
  // With no fixed Game Master, people come and go, so once everyone has left the next person
  // starts a fresh session.
  if (settings_.first_player_game_master) {
    empty_session_reset_.emplace(clock, settings_.reset_when_empty,
                                 SessionParts{.player_store = &player_store_,
                                              .waiting_players = &waiting_players_,
                                              .presence = &presence_,
                                              .session = &session_,
                                              .player_colours = &player_colours_,
                                              .game_master_role = &game_master_role_},
                                 [this] { reset_to_default_game(*this); });
  }
}

const ServerSettings& ServerContext::settings() const { return settings_; }

Clock& ServerContext::clock() const { return *clock_; }

const Log& ServerContext::log() const { return log_; }

RateLimiter& ServerContext::auth_rate_limiter() { return auth_rate_limiter_; }

const std::string& ServerContext::player_key() const { return player_key_; }

const GameMasterRole& ServerContext::game_master_role() const { return game_master_role_; }

GameMasterRole& ServerContext::game_master_role() { return game_master_role_; }

const http::FileSource& ServerContext::files() const { return files_; }

const GameRegistry& ServerContext::registry() const { return registry_; }

PlayerStore& ServerContext::player_store() { return player_store_; }

Session& ServerContext::session() { return session_; }

Presence& ServerContext::presence() { return presence_; }

MedalRecorder& ServerContext::medal_recorder() { return medal_recorder_; }

PlayerColours& ServerContext::player_colours() { return player_colours_; }

WaitingPlayers& ServerContext::waiting_players() { return waiting_players_; }

EmptySessionReset* ServerContext::empty_session_reset() {
  return empty_session_reset_ ? &*empty_session_reset_ : nullptr;
}

CurrentGame& ServerContext::current_game() { return current_game_; }

Game& ServerContext::game() const { return *current_game_.instance; }

const GameDefinition* ServerContext::selected_game() const {
  return registry_.get_game(current_game_.selected_id);
}

const std::string& ServerContext::session_id() const { return session_id_; }

void ServerContext::renew_session_id() { session_id_ = random_key(settings_.key_length); }

std::list<EventStreamClient>& ServerContext::event_streams() { return event_streams_; }

ConnectionTracker& ServerContext::event_stream_tracker() { return event_stream_tracker_; }

std::string& ServerContext::last_takeover() { return last_takeover_; }

GameContext ServerContext::game_context(std::function<void()> on_state_change) {
  return {*clock_,
          random_,
          player_store_,
          session_,
          word_lists_,
          settings_.client_grace,
          std::move(on_state_change)};
}

}  // namespace lancade
