// The server's settings, read once at startup.
#pragma once

#include <chrono>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <map>
#include <optional>
#include <string>
#include <string_view>

namespace lancade {

/// Looks a setting up by its environment variable name (`HOST`, `PORT`...): the host program's
/// environment, the app's settings or the firmware's fixed values. Nullopt when it isn't set.
using SettingLookup = std::function<std::optional<std::string>(std::string_view name)>;

/// The settings that are set, by name, such as the app's settings map.
using SettingTable = std::map<std::string, std::string, std::less<>>;

/**
 * @brief A lookup that reads settings from a table.
 * @param table The settings that are set.
 * @return The lookup.
 */
[[nodiscard]] SettingLookup table_lookup(SettingTable table);

/// The server's settings. An empty value counts as unset, as Node's `||` reads it.
struct ServerSettings {
  /// `HOST`: the address to listen on, or nullopt to pick the LAN address.
  std::optional<std::string> explicit_host;
  /// `PORT`, or a random port from 3000 to 3100; 0 picks any free port.
  std::uint16_t port = 0;
  /// `CLIENT_GRACE_MS`: how long timed games wait for late finishes.
  std::chrono::milliseconds client_grace{};
  /// `KEY_LENGTH`: the length of the access keys, at least 6.
  std::size_t key_length = 0;
  /// `FIRST_PLAYER_GAME_MASTER`: the first player to join becomes Game Master.
  bool first_player_game_master = false;
  /// `RESET_WHEN_EMPTY_MS`: how long the server must be empty before the session resets.
  std::chrono::milliseconds reset_when_empty{};
  /// `OFFLINE_HOST`: the network has no internet, so the server serves the guides and videos.
  bool offline_host = false;
  /// `STATIC_DIR`: the built frontend; empty serves none.
  std::string static_dir;
  /// `WORDS_DATA_DIR`: the word lists read at runtime.
  std::string words_data_dir;
  /// `DOCS_DIR`: the full guides and demo videos an offline host serves.
  std::string docs_dir;
  /// `GAMES_CONFIG_PATH`: the games config; empty uses the copy built in.
  std::string games_config_path;
};

/**
 * @brief Reads and checks the server's settings. Paths have no defaults here: the host program
 * fills any it has.
 * @param lookup Where the settings are looked up.
 * @return The settings.
 * @throws std::invalid_argument When a number setting isn't a whole number in its range.
 */
[[nodiscard]] ServerSettings read_server_settings(const SettingLookup& lookup);

}  // namespace lancade
