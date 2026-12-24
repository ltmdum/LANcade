#include "shared/stores/player-store.hpp"

#include <algorithm>
#include <array>
#include <cstdint>
#include <iterator>
#include <string>
#include <string_view>
#include <vector>

#include "http/text.hpp"
#include "shared/types.hpp"
#include "shared/utils/locale-compare.hpp"
#include "shared/utils/secure-random.hpp"

namespace lancade {
namespace {

/// JavaScript's `trim` whitespace within ASCII.
constexpr std::string_view kWhitespace = " \t\n\v\f\r";

/**
 * @brief Whether two names are the same in any case, as `toLowerCase` compares them for ASCII.
 * @param a A name.
 * @param b Another.
 * @return True when they are.
 */
bool same_name(std::string_view a, std::string_view b) {
  const auto lower = [](char c) {
    return c >= 'A' && c <= 'Z' ? static_cast<char>(c - 'A' + 'a') : c;
  };
  return std::ranges::equal(a, b, [&lower](char x, char y) { return lower(x) == lower(y); });
}

}  // namespace

std::string create_player_id() {
  constexpr std::string_view kHex = "0123456789abcdef";
  std::array<std::uint8_t, 8> bytes{};
  fill_secure_random(bytes);
  std::string id;
  for (const std::uint8_t byte : bytes) {
    id += kHex[byte >> 4U];
    id += kHex[byte & 0xFU];
  }
  return id;
}

std::vector<PlayerInfo> PlayerStore::list_players() const {
  std::vector<PlayerInfo> players;
  std::ranges::transform(players_, std::back_inserter(players), [](const Player& player) {
    return PlayerInfo{.id = player.id, .name = player.name};
  });
  std::ranges::stable_sort(players, [](const PlayerInfo& a, const PlayerInfo& b) {
    return locale_compare(a.name, b.name) < 0;
  });
  return players;
}

std::string PlayerStore::get_player_name(std::string_view player_id) const {
  if (const Player* player = find(player_id)) {
    return player->name;
  }
  const auto removed = removed_names_.find(player_id);
  return removed == removed_names_.end() ? "Unknown" : removed->second;
}

bool PlayerStore::has_player(std::string_view player_id) const {
  return find(player_id) != nullptr;
}

std::vector<std::string> PlayerStore::get_player_ids() const {
  std::vector<std::string> ids;
  std::ranges::transform(players_, std::back_inserter(ids), &Player::id);
  return ids;
}

JoinPlayerResult PlayerStore::join_player(const JoinPlayerPayload& payload) {
  const std::string name(http::trim(payload.name, kWhitespace));
  if (name.empty()) {
    return {.ok = false, .player_id = {}, .name = {}, .error = "name_required"};
  }
  const bool taken = std::ranges::any_of(players_, [&](const Player& player) {
    return same_name(player.name, name) && player.id != payload.player_id;
  });
  if (taken) {
    return {.ok = false, .player_id = {}, .name = {}, .error = "name_taken"};
  }
  auto player = std::ranges::find(players_, payload.player_id, &Player::id);
  if (player == players_.end()) {
    players_.push_back(
        {.id = payload.player_id ? *payload.player_id : create_player_id(), .name = name});
    player = std::prev(players_.end());
  } else {
    player->name = name;
  }
  return {.ok = true, .player_id = player->id, .name = player->name, .error = {}};
}

bool PlayerStore::remove_player(std::string_view player_id) {
  const auto player = std::ranges::find(players_, player_id, &Player::id);
  if (player == players_.end()) {
    return false;
  }
  removed_names_.insert_or_assign(player->id, player->name);
  players_.erase(player);
  return true;
}

void PlayerStore::clear() {
  players_.clear();
  removed_names_.clear();
}

const PlayerStore::Player* PlayerStore::find(std::string_view player_id) const {
  const auto player = std::ranges::find(players_, player_id, &Player::id);
  return player == players_.end() ? nullptr : &*player;
}

}  // namespace lancade
