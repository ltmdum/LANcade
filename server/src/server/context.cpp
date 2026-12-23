#include "server/context.hpp"

#include <string>
#include <utility>

#include "http/file-source.hpp"
#include "server/random-key.hpp"
#include "server/settings.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {

ServerContext::ServerContext(ServerSettings settings, Clock& clock)
    : settings_(std::move(settings)),
      clock_(&clock),
      player_key_(random_key(settings_.key_length)),
      game_master_key_(random_key(settings_.key_length)) {}

const ServerSettings& ServerContext::settings() const { return settings_; }

Clock& ServerContext::clock() const { return *clock_; }

const std::string& ServerContext::player_key() const { return player_key_; }

const std::string& ServerContext::game_master_key() const { return game_master_key_; }

const http::FileSource& ServerContext::files() const { return files_; }

}  // namespace lancade
