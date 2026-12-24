#include "plugins/config.hpp"

#include <nlohmann/json.hpp>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <vector>

#include "http/file-source.hpp"
#include "plugins/games-config.hpp"
#include "plugins/registry.hpp"
#include "plugins/types.hpp"
#include "server/log.hpp"

namespace lancade {
namespace {

/**
 * @brief Reads one entry of the config's `games`, as Node's `normalizeEntry` does.
 * @param entry The entry.
 * @return Its id.
 * @throws std::runtime_error When it isn't an object with a text `id`.
 */
std::string id_of(const nlohmann::ordered_json& entry) {
  const std::string invalid = "Invalid game entry in config: " + entry.dump();
  // Like JavaScript's typeof, an array counts as an object here.
  if (!entry.is_object() && !entry.is_array()) {
    throw std::runtime_error(invalid + R"( (must be an object with "id" field))");
  }
  const auto id = entry.is_object() ? entry.find("id") : entry.end();
  if (id == entry.end() || !id->is_string()) {
    throw std::runtime_error(invalid + R"( (missing or invalid "id" field))");
  }
  return id->get<std::string>();
}

/**
 * @brief Joins text with commas, as JavaScript's `join(', ')` does.
 * @param parts The text.
 * @return It, joined.
 */
std::string joined(const std::vector<std::string>& parts) {
  std::string text;
  for (const std::string& part : parts) {
    text += (text.empty() ? "" : ", ") + part;
  }
  return text;
}

/**
 * @brief Reads the config file, as Node's `loadGamesConfig` does.
 * @param files Where files are read.
 * @param path Its path.
 * @return Its text, or nullopt when nothing is there.
 * @throws std::runtime_error When something is there that can't be read, such as a folder.
 */
std::optional<std::string> read_config(const http::FileSource& files, const std::string& path) {
  try {
    return http::read_whole_file(files, path);
  } catch (const std::runtime_error& error) {
    throw std::runtime_error(std::string("Failed to read games config: ") + error.what());
  }
}

}  // namespace

std::vector<std::string> parse_games_config(std::string_view text) {
  nlohmann::ordered_json config;
  try {
    config = nlohmann::ordered_json::parse(text);
  } catch (const nlohmann::ordered_json::parse_error& error) {
    throw std::runtime_error(std::string("Invalid JSON in games.config.json: ") + error.what());
  }
  // Like JavaScript's typeof, an array counts as an object here, then has no games.
  if (!config.is_object() && !config.is_array()) {
    throw std::runtime_error("games.config.json must be an object");
  }
  const auto games = config.is_object() ? config.find("games") : config.end();
  if (games == config.end() || !games->is_array()) {
    throw std::runtime_error(R"(games.config.json must have a "games" array)");
  }
  std::vector<std::string> ids;
  for (const auto& entry : *games) {
    ids.push_back(id_of(entry));
  }
  return ids;
}

std::vector<std::string> load_games_config(const http::FileSource& files, const std::string& path,
                                           const Log& log) {
  if (!path.empty()) {
    if (const auto text = read_config(files, path)) {
      return parse_games_config(*text);
    }
    log(LogLevel::warn, "GAMES_CONFIG_PATH set but file not found: " + path);
  }
  // Node finds games.config.json from its own source folder. A C++ program can be built,
  // downloaded or flashed anywhere, so it falls back on the copy built in (LANcade#23): the
  // desktop program runs from any folder, the firmware passes no path and gets every game, and
  // the app always passes its free or all-games config. An edited games.config.json takes
  // effect here only after a rebuild.
  return parse_games_config(kBuiltInGamesConfig);
}

GameRegistry initialize_games(const std::vector<GameDefinition>& games,
                              const std::vector<std::string>& ids) {
  GameRegistry registry(games);
  const std::vector<std::string> unknown = registry.set_enabled_games(ids);
  if (!unknown.empty()) {
    throw std::runtime_error("Unknown game(s) in games.config.json: " + joined(unknown) +
                             ". Available games: " + joined(registry.get_all_registered_ids()));
  }
  if (ids.empty()) {
    throw std::runtime_error("No games enabled in games.config.json. Add at least one game.");
  }
  return registry;
}

}  // namespace lancade
