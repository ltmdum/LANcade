#include "server/settings.hpp"

#include <algorithm>
#include <array>
#include <charconv>
#include <chrono>
#include <cstdint>
#include <limits>
#include <memory>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <system_error>
#include <utility>

#include "shared/utils/secure-random.hpp"

namespace lancade {
namespace {

/// The longest a duration setting can be: the longest delay Node's `setTimeout` takes.
constexpr std::uint64_t kLongestMs = std::numeric_limits<std::int32_t>::max();

/// The longest access key: plenty, while a typo can't ask for gigabytes.
constexpr std::uint64_t kLongestKey = 256;

/// The shortest access key: shorter `KEY_LENGTH` values are raised to it.
constexpr std::size_t kShortestKey = 6;

/// `PORT` when it isn't set: a random port from 3000 to 3100.
constexpr std::uint16_t kFirstDefaultPort = 3000;
constexpr std::uint16_t kDefaultPorts = 101;

/// `CLIENT_GRACE_MS` when it isn't set.
constexpr std::chrono::milliseconds kDefaultClientGrace{5000};

/// `KEY_LENGTH` when it isn't set.
constexpr std::uint64_t kDefaultKeyLength = 8;

/// `RESET_WHEN_EMPTY_MS` when it isn't set: ten minutes, Node's `RESET_WHEN_EMPTY_AFTER_MS`.
constexpr std::chrono::milliseconds kResetWhenEmptyAfter{std::chrono::minutes{10}};

/**
 * @brief Looks a setting up, counting an empty value as unset.
 * @param lookup Where settings are looked up.
 * @param name The setting's name.
 * @return Its value, or nullopt.
 */
std::optional<std::string> setting(const SettingLookup& lookup, std::string_view name) {
  auto value = lookup(name);
  if (value && value->empty()) {
    return std::nullopt;
  }
  return value;
}

/**
 * @brief Reads a whole-number setting.
 * @param lookup Where settings are looked up.
 * @param name The setting's name.
 * @param fallback The value when it isn't set.
 * @param most The largest value allowed.
 * @return The value.
 * @throws std::invalid_argument When it isn't a whole number from 0 to `most`.
 */
std::uint64_t whole_number(const SettingLookup& lookup, std::string_view name,
                           std::uint64_t fallback, std::uint64_t most) {
  const auto text = setting(lookup, name);
  if (!text) {
    return fallback;
  }
  std::uint64_t value = 0;
  const char* end = std::to_address(text->end());
  const auto [stop, error] = std::from_chars(std::to_address(text->begin()), end, value);
  if (error != std::errc{} || stop != end || value > most) {
    throw std::invalid_argument(std::string(name) + " must be a whole number from 0 to " +
                                std::to_string(most) + " (got \"" + *text + "\").");
  }
  return value;
}

/**
 * @brief Reads a true-or-false setting: only `true` is true.
 * @param lookup Where settings are looked up.
 * @param name The setting's name.
 * @return The value.
 */
bool flag(const SettingLookup& lookup, std::string_view name) {
  return setting(lookup, name) == "true";
}

/**
 * @brief Picks `PORT`'s default from the operating system's secure random source.
 * @return A port from 3000 to 3100.
 */
std::uint16_t random_default_port() {
  std::array<std::uint8_t, 1> byte{};
  fill_secure_random(byte);
  return kFirstDefaultPort + (byte[0] % kDefaultPorts);
}

}  // namespace

SettingLookup table_lookup(SettingTable table) {
  return [table = std::move(table)](std::string_view name) -> std::optional<std::string> {
    const auto found = table.find(name);
    return found == table.end() ? std::nullopt : std::optional(found->second);
  };
}

ServerSettings read_server_settings(const SettingLookup& lookup) {
  constexpr std::uint64_t kLastPort = std::numeric_limits<std::uint16_t>::max();
  ServerSettings settings;
  settings.explicit_host = setting(lookup, "HOST");
  settings.port =
      static_cast<std::uint16_t>(whole_number(lookup, "PORT", random_default_port(), kLastPort));
  settings.client_grace = std::chrono::milliseconds(
      whole_number(lookup, "CLIENT_GRACE_MS", kDefaultClientGrace.count(), kLongestMs));
  settings.key_length = std::max(
      kShortestKey,
      static_cast<std::size_t>(whole_number(lookup, "KEY_LENGTH", kDefaultKeyLength, kLongestKey)));
  settings.first_player_game_master = flag(lookup, "FIRST_PLAYER_GAME_MASTER");
  settings.reset_when_empty = std::chrono::milliseconds(
      whole_number(lookup, "RESET_WHEN_EMPTY_MS", kResetWhenEmptyAfter.count(), kLongestMs));
  settings.offline_host = flag(lookup, "OFFLINE_HOST");
  settings.static_dir = setting(lookup, "STATIC_DIR").value_or("");
  settings.words_data_dir = setting(lookup, "WORDS_DATA_DIR").value_or("");
  settings.docs_dir = setting(lookup, "DOCS_DIR").value_or("");
  settings.games_config_path = setting(lookup, "GAMES_CONFIG_PATH").value_or("");
  return settings;
}

}  // namespace lancade
