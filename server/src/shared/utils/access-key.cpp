#include "shared/utils/access-key.hpp"

#include <optional>
#include <string>
#include <string_view>

#include "shared/utils/safe-compare.hpp"

namespace lancade {

std::optional<AccessLevel> classify_access_key(const std::optional<std::string>& candidate,
                                               std::string_view game_master_key,
                                               std::string_view player_key) {
  if (!candidate || candidate->size() != game_master_key.size() ||
      candidate->size() != player_key.size()) {
    return std::nullopt;
  }
  if (safe_compare(*candidate, game_master_key)) {
    return AccessLevel::game_master;
  }
  if (safe_compare(*candidate, player_key)) {
    return AccessLevel::player;
  }
  return std::nullopt;
}

}  // namespace lancade
