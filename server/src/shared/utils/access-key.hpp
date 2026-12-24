// Which access an invite link's key gives.
#pragma once

#include <cstdint>
#include <optional>
#include <string>
#include <string_view>

namespace lancade {

/// What a key lets a request do: everything, or only what players do.
enum class AccessLevel : std::uint8_t { game_master, player };

/**
 * @brief Compares a request's key with the Game Master's and the players' keys, in constant time.
 * @param candidate The key the request carries, or nullopt when it carries none as text.
 * @param game_master_key The Game Master's key.
 * @param player_key The players' key.
 * @return The access it gives, or nullopt when it matches neither key.
 */
[[nodiscard]] std::optional<AccessLevel> classify_access_key(
    const std::optional<std::string>& candidate, std::string_view game_master_key,
    std::string_view player_key);

}  // namespace lancade
