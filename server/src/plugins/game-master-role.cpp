#include "plugins/game-master-role.hpp"

#include <functional>
#include <optional>
#include <string>
#include <string_view>
#include <utility>

#include "plugins/presence.hpp"
#include "shared/constants.hpp"
#include "shared/types.hpp"
#include "shared/utils/clock.hpp"
#include "shared/utils/secure-random.hpp"

namespace lancade {

GameMasterRole::GameMasterRole(const Clock& clock, std::function<std::string()> new_key,
                               bool first_player_game_master, std::function<void()> on_handover)
    : clock_(&clock),
      new_key_(std::move(new_key)),
      first_player_game_master_(first_player_game_master),
      on_handover_(std::move(on_handover)),
      key_(new_key_()) {}

const std::string& GameMasterRole::key() const { return key_; }

bool GameMasterRole::is_retired(std::string_view key) const { return retired_.contains(key); }

bool GameMasterRole::heartbeat(const std::string& page_id,
                               const std::optional<std::string>& player_id) {
  last_seen_ = clock_->now();
  const std::optional<std::string> before = game_master_player_;
  if (can_connect(page_id)) {
    game_master_player_ = player_id;
  }
  if (holder_ && holder_->page_id == page_id) {
    holder_->seen_at = clock_->now();
  }
  return game_master_player_ != before;
}

const std::optional<std::string>& GameMasterRole::player_id() const { return game_master_player_; }

bool GameMasterRole::can_connect(std::string_view page_id) const {
  return !holder_ || holder_->page_id == page_id ||
         clock_->now() - holder_->seen_at >= kOfflineAfter.count();
}

void GameMasterRole::connect(const std::string& page_id) {
  last_seen_ = clock_->now();
  holder_ = Holder{.page_id = page_id, .seen_at = clock_->now()};
}

void GameMasterRole::disconnect(std::string_view page_id) {
  if (holder_ && holder_->page_id == page_id) {
    holder_.reset();
  }
}

TakeoverRequestOutcome GameMasterRole::request(const PlayerInfo& player) {
  if (pending_) {
    return {.ok = false, .token = {}, .error = "already_requested"};
  }
  if (!may_ask()) {
    return {.ok = false, .token = {}, .error = "game_master_online"};
  }
  std::string token = random_hex(16);
  if (!last_seen_) {
    grant(player, token);
  } else {
    pending_ =
        Pending{.player = player, .token = token, .ends_at = clock_->now() + kAnswerWithin.count()};
  }
  return {.ok = true, .token = std::move(token), .error = {}};
}

bool GameMasterRole::answer(bool accept) {
  if (!pending_) {
    return false;
  }
  if (accept) {
    const Pending accepted = *pending_;
    grant(accepted.player, accepted.token);
  } else {
    pending_.reset();
    last_seen_ = clock_->now();
  }
  return true;
}

bool GameMasterRole::tick() {
  if (!pending_ || clock_->now() < pending_->ends_at) {
    return false;
  }
  const Pending due = *pending_;
  grant(due.player, due.token);
  return true;
}

std::optional<std::string> GameMasterRole::claim(std::string_view token) {
  if (!granted_ || granted_->token != token) {
    return std::nullopt;
  }
  std::string key = std::move(granted_->key);
  granted_.reset();
  return key;
}

GameMasterTakeoverState GameMasterRole::state(bool game_needs_game_master) const {
  GameMasterTakeoverState state{.available = game_needs_game_master && may_ask(),
                                .no_game_master_yet = !last_seen_};
  if (pending_) {
    state.request = PendingTakeover{.player_id = pending_->player.id,
                                    .name = pending_->player.name,
                                    .ends_at = pending_->ends_at};
  }
  return state;
}

const std::optional<std::string>& GameMasterRole::last_handover() const { return handover_name_; }

void GameMasterRole::reset() {
  renew_key();
  last_seen_.reset();
  holder_.reset();
  pending_.reset();
  granted_.reset();
  handover_name_.reset();
  game_master_player_.reset();
}

bool GameMasterRole::may_ask() const {
  if (pending_) {
    return false;
  }
  if (!last_seen_) {
    return first_player_game_master_;
  }
  return clock_->now() - *last_seen_ >= kTakeoverAfter.count();
}

void GameMasterRole::grant(const PlayerInfo& player, const std::string& token) {
  renew_key();
  granted_ = Granted{.token = token, .key = key_};
  pending_.reset();
  last_seen_ = clock_->now();
  handover_name_ = player.name;
  game_master_player_.reset();
  on_handover_();
}

void GameMasterRole::renew_key() { retired_.insert(std::exchange(key_, new_key_())); }

}  // namespace lancade
