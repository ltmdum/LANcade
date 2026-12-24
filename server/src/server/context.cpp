#include "server/context.hpp"

#include <functional>
#include <string>
#include <utility>

#include "http/file-source.hpp"
#include "plugins/config.hpp"
#include "plugins/games.hpp"
#include "plugins/registry.hpp"
#include "plugins/types.hpp"
#include "server/log.hpp"
#include "server/random-key.hpp"
#include "server/settings.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/stores/session-store.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {

ServerContext::ServerContext(ServerSettings settings, Clock& clock, const Log& log)
    : settings_(std::move(settings)),
      clock_(&clock),
      player_key_(random_key(settings_.key_length)),
      game_master_key_(random_key(settings_.key_length)),
      registry_(initialize_games(game_list(),
                                 load_games_config(files_, settings_.games_config_path, log))),
      word_lists_(files_, settings_.words_data_dir) {}

const ServerSettings& ServerContext::settings() const { return settings_; }

Clock& ServerContext::clock() const { return *clock_; }

const std::string& ServerContext::player_key() const { return player_key_; }

const std::string& ServerContext::game_master_key() const { return game_master_key_; }

const http::FileSource& ServerContext::files() const { return files_; }

const GameRegistry& ServerContext::registry() const { return registry_; }

PlayerStore& ServerContext::player_store() { return player_store_; }

Session& ServerContext::session() { return session_; }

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
