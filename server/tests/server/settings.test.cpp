// The server's settings, read once by their environment variable names.
#include "server/settings.hpp"

#include <catch2/catch_test_macros.hpp>
#include <catch2/matchers/catch_matchers_exception.hpp>
#include <chrono>
#include <stdexcept>
#include <string>

#include "server/fake-settings.hpp"

namespace lancade {
namespace {

using testing::fake_settings;
using namespace std::chrono_literals;

TEST_CASE("Unset or empty settings take Node's defaults, and paths stay unset") {
  const auto settings = read_server_settings(fake_settings({{"HOST", ""}, {"STATIC_DIR", ""}}));

  CHECK_FALSE(settings.explicit_host);
  CHECK(settings.port >= 3000);
  CHECK(settings.port <= 3100);
  CHECK(settings.client_grace == 5000ms);
  CHECK(settings.key_length == 8);
  CHECK_FALSE(settings.first_player_game_master);
  CHECK(settings.reset_when_empty == 600000ms);
  CHECK_FALSE(settings.offline_host);
  CHECK(settings.static_dir.empty());
  CHECK(settings.words_data_dir.empty());
  CHECK(settings.docs_dir.empty());
  CHECK(settings.games_config_path.empty());
}

TEST_CASE("Settings are read by their environment variable names, with keys at least 6 long") {
  const auto settings = read_server_settings(fake_settings({
      {"HOST", "127.0.0.1"},
      {"PORT", "0"},
      {"CLIENT_GRACE_MS", "250"},
      {"KEY_LENGTH", "4"},
      {"FIRST_PLAYER_GAME_MASTER", "true"},
      {"RESET_WHEN_EMPTY_MS", "1000"},
      {"OFFLINE_HOST", "true"},
      {"STATIC_DIR", "dist"},
      {"WORDS_DATA_DIR", "words"},
      {"DOCS_DIR", "docs"},
      {"GAMES_CONFIG_PATH", "games.config.json"},
  }));

  CHECK(settings.explicit_host == "127.0.0.1");
  CHECK(settings.port == 0);
  CHECK(settings.client_grace == 250ms);
  CHECK(settings.key_length == 6);
  CHECK(settings.first_player_game_master);
  CHECK(settings.reset_when_empty == 1000ms);
  CHECK(settings.offline_host);
  CHECK(settings.static_dir == "dist");
  CHECK(settings.words_data_dir == "words");
  CHECK(settings.docs_dir == "docs");
  CHECK(settings.games_config_path == "games.config.json");
}

TEST_CASE("A number setting that isn't a whole number in range is refused, naming the setting") {
  /// A setting's value, and the error it gets.
  struct Refused {
    std::string name;
    std::string value;
    std::string error;
  };
  for (const auto& [name, value, error] : {
           Refused{"PORT", "65536",
                   R"(PORT must be a whole number from 0 to 65535 (got "65536").)"},
           Refused{"CLIENT_GRACE_MS", "-1",
                   R"(CLIENT_GRACE_MS must be a whole number from 0 to 2147483647 (got "-1").)"},
           Refused{"KEY_LENGTH", "8 chars",
                   R"(KEY_LENGTH must be a whole number from 0 to 256 (got "8 chars").)"},
           Refused{"RESET_WHEN_EMPTY_MS", "x",
                   R"(RESET_WHEN_EMPTY_MS must be a whole number from 0 to 2147483647 (got "x").)"},
       }) {
    INFO(name);
    CHECK_THROWS_MATCHES(read_server_settings(fake_settings({{name, value}})),
                         std::invalid_argument, Catch::Matchers::Message(error));
  }
}

}  // namespace
}  // namespace lancade
