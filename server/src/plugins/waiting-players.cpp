#include "plugins/waiting-players.hpp"

#include <algorithm>
#include <cstddef>
#include <functional>
#include <optional>
#include <string>
#include <utility>

#include "plugins/medal-recorder.hpp"
#include "plugins/presence.hpp"
#include "plugins/types.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"

namespace lancade {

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
  const std::optional<std::string> known_id = is_player ? device_id : std::nullopt;
  if (is_name_taken(request.name, known_id)) {
    return {.ok = false, .player_id = {}, .name = {}, .waiting = false, .error = "name_taken"};
  }
  if (known_id) {
    return rejoin(game, *known_id, request.name);
  }
  if (max_players && player_store_->get_player_ids().size() >= *max_players) {
    return {.ok = false, .player_id = {}, .name = {}, .waiting = false, .error = "game_full"};
  }
  return join_game(game, request.name, create_player_id());
}

EjectOutcome WaitingPlayers::eject(Game& game, const std::string& player_id,
                                   std::size_t min_players) {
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

void WaitingPlayers::clear() { last_ejection_.reset(); }

bool WaitingPlayers::is_name_taken(const std::string& name,
                                   const std::optional<std::string>& player_id) const {
  return std::ranges::any_of(player_store_->list_players(), [&](const PlayerInfo& player) {
    return player.id != player_id && same_name(player.name, name);
  });
}

JoinOutcome WaitingPlayers::join_game(Game& game, const std::string& name,
                                      const std::string& player_id) {
  JoinPlayerResult result = game.join_player({.name = name, .player_id = player_id});
  if (!result.ok) {
    return {.ok = false, .player_id = {}, .name = {}, .waiting = false, .error = result.error};
  }
  return {.ok = true,
          .player_id = std::move(result.player_id),
          .name = std::move(result.name),
          .waiting = false,
          .error = {}};
}

JoinOutcome WaitingPlayers::rejoin(Game& game, const std::string& player_id,
                                   const std::string& name) {
  const std::string before = player_store_->get_player_name(player_id);
  if (!same_name(before, name) && medal_recorder_->has_medals(name)) {
    return {.ok = false, .player_id = {}, .name = {}, .waiting = false, .error = "name_taken"};
  }
  JoinOutcome outcome = join_game(game, name, player_id);
  if (outcome.ok && before != outcome.name) {
    medal_recorder_->rename(before, outcome.name);
  }
  return outcome;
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
  if (has_enough_players(left, min_players)) {
    const bool round_ended = game.remove_player(player_id);
    return round_ended ? std::optional(EjectionEnded::round) : std::nullopt;
  }
  game.end_game();
  return EjectionEnded::game;
}

}  // namespace lancade
