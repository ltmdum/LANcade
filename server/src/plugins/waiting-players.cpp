#include "plugins/waiting-players.hpp"

#include <algorithm>
#include <cstddef>
#include <functional>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "plugins/medal-recorder.hpp"
#include "plugins/presence.hpp"
#include "plugins/types.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"

namespace lancade {
namespace {

/**
 * @brief A refused join.
 * @param error Why.
 * @return The outcome.
 */
JoinOutcome join_refusal(std::string error) {
  return {.ok = false, .player_id = {}, .name = {}, .waiting = false, .error = std::move(error)};
}

}  // namespace

bool has_enough_players(std::size_t count, std::size_t min_players) { return count >= min_players; }

WaitingPlayers::WaitingPlayers(PlayerStore& player_store, const Presence& presence,
                               MedalRecorder& medal_recorder, std::function<void()> on_change)
    : player_store_(&player_store),
      presence_(&presence),
      medal_recorder_(&medal_recorder),
      on_change_(std::move(on_change)) {}

JoinOutcome WaitingPlayers::join(Game& game, const JoinRequest& request,
                                 std::optional<std::size_t> max_players) {
  const auto& device_id = request.player_id;
  const bool is_player = device_id && player_store_->has_player(*device_id);
  const bool is_waiting = device_id && find_waiting(*device_id) != waiting_.end();
  const std::optional<std::string> known_id = is_player || is_waiting ? device_id : std::nullopt;
  if (is_name_taken(request.name, known_id)) {
    return join_refusal("name_taken");
  }
  if (known_id) {
    return rejoin(game, *known_id, is_player, request.name);
  }
  if (max_players && player_store_->get_player_ids().size() + waiting_.size() >= *max_players) {
    return join_refusal("game_full");
  }
  std::string player_id = create_player_id();
  if (game.get_lifecycle_stage() != LifecycleStage::playing) {
    return join_game(game, request.name, player_id);
  }
  waiting_.push_back({.id = player_id, .name = request.name});
  on_change_();
  return {.ok = true,
          .player_id = std::move(player_id),
          .name = request.name,
          .waiting = true,
          .error = {}};
}

void WaitingPlayers::admit(Game& game) {
  if (waiting_.empty() || game.get_lifecycle_stage() == LifecycleStage::playing) {
    return;
  }
  const std::vector<PlayerInfo> admitted = list();
  waiting_.clear();
  for (const PlayerInfo& player : admitted) {
    game.join_player({.name = player.name, .player_id = player.id});
  }
}

EjectOutcome WaitingPlayers::eject(Game& game, const std::string& player_id,
                                   std::size_t min_players) {
  if (const auto waiting = find_waiting(player_id); waiting != waiting_.end()) {
    waiting_.erase(waiting);
    on_change_();
    return {};
  }
  if (!player_store_->has_player(player_id)) {
    return {.ok = false, .error = "player_not_found"};
  }
  const LifecycleStage stage = game.get_lifecycle_stage();
  if (!may_eject(stage, player_id)) {
    return {.ok = false, .error = "not_ejectable_now"};
  }
  std::string name = player_store_->get_player_name(player_id);
  player_store_->remove_player(player_id);
  if (stage == LifecycleStage::playing || stage == LifecycleStage::between_rounds) {
    const auto ended = remove_from_game(game, player_id, min_players);
    last_ejection_ = LastEjection{.notice = {.name = std::move(name), .ended = ended},
                                  .game = &game,
                                  .stage = game.get_lifecycle_stage()};
  } else {
    game.remove_player(player_id);
    last_ejection_.reset();
  }
  on_change_();
  return {};
}

std::optional<EjectionNotice> WaitingPlayers::ejection(const Game& game) {
  if (last_ejection_ &&
      (last_ejection_->game != &game || last_ejection_->stage != game.get_lifecycle_stage())) {
    last_ejection_.reset();
  }
  if (!last_ejection_) {
    return std::nullopt;
  }
  return last_ejection_->notice;
}

std::vector<PlayerInfo> WaitingPlayers::list() const {
  std::vector<PlayerInfo> players = waiting_;
  sort_by_name(players);
  return players;
}

void WaitingPlayers::clear() {
  waiting_.clear();
  last_ejection_.reset();
}

bool WaitingPlayers::is_name_taken(const std::string& name,
                                   const std::optional<std::string>& player_id) const {
  const auto taken = [&](const PlayerInfo& player) {
    return player.id != player_id && same_name(player.name, name);
  };
  return std::ranges::any_of(player_store_->list_players(), taken) ||
         std::ranges::any_of(waiting_, taken);
}

std::vector<PlayerInfo>::iterator WaitingPlayers::find_waiting(const std::string& player_id) {
  return std::ranges::find(waiting_, player_id, &PlayerInfo::id);
}

JoinOutcome WaitingPlayers::join_game(Game& game, const std::string& name,
                                      const std::string& player_id) {
  JoinPlayerResult result = game.join_player({.name = name, .player_id = player_id});
  if (!result.ok) {
    return join_refusal(std::move(result.error));
  }
  return {.ok = true,
          .player_id = std::move(result.player_id),
          .name = std::move(result.name),
          .waiting = false,
          .error = {}};
}

JoinOutcome WaitingPlayers::rejoin(Game& game, const std::string& player_id, bool is_player,
                                   const std::string& name) {
  const auto waiting = find_waiting(player_id);
  const std::string before = is_player ? player_store_->get_player_name(player_id) : waiting->name;
  if (!same_name(before, name) && medal_recorder_->has_medals(name)) {
    return join_refusal("name_taken");
  }
  if (is_player) {
    JoinOutcome outcome = join_game(game, name, player_id);
    if (outcome.ok && before != outcome.name) {
      medal_recorder_->rename(before, outcome.name);
    }
    return outcome;
  }
  if (before != name) {
    medal_recorder_->rename(before, name);
  }
  waiting->name = name;
  on_change_();
  return {.ok = true, .player_id = player_id, .name = name, .waiting = true, .error = {}};
}

bool WaitingPlayers::may_eject(LifecycleStage stage, const std::string& player_id) const {
  if (stage == LifecycleStage::playing) {
    return std::ranges::find(presence_->inactive(), player_id) != presence_->inactive().end();
  }
  if (stage == LifecycleStage::between_rounds) {
    return std::ranges::find(presence_->offline(), player_id) != presence_->offline().end();
  }
  return true;
}

std::optional<EjectionEnded> WaitingPlayers::remove_from_game(Game& game,
                                                              const std::string& player_id,
                                                              std::size_t min_players) {
  const std::size_t left = player_store_->get_player_ids().size();
  if (has_enough_players(left + waiting_.size(), min_players)) {
    const bool round_ended = game.remove_player(player_id);
    if (has_enough_players(left, min_players) ||
        game.get_lifecycle_stage() != LifecycleStage::playing) {
      return round_ended ? std::optional(EjectionEnded::round) : std::nullopt;
    }
  }
  game.end_game();
  return EjectionEnded::game;
}

}  // namespace lancade
