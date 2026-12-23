// Everything a running server holds.
#pragma once

#include <string>

#include "http/file-source.hpp"
#include "server/settings.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {

/// Everything a running server holds: its settings, clock, keys and files.
class ServerContext {
 public:
  /**
   * @brief A fresh session, with new access keys.
   * @param settings The server's settings.
   * @param clock Where the server reads the time and sets timers. It must outlive the context.
   */
  ServerContext(ServerSettings settings, Clock& clock);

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

 private:
  ServerSettings settings_;
  Clock* clock_;
  std::string player_key_;
  std::string game_master_key_;
  http::DiskFiles files_;
};

}  // namespace lancade
