#include "plugins/fake-game.hpp"

#include <chrono>
#include <memory>
#include <nlohmann/json.hpp>
#include <string>
#include <utility>
#include <vector>

#include "plugins/types.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"
#include "shared/utils/json-object.hpp"
#include "test-host/virtual-clock.hpp"

namespace lancade::testing {

FakeGameContext::FakeGameContext(std::vector<double> numbers)
    : random_(std::move(numbers)), word_lists_(files_, LANCADE_WORDS_DATA_DIR) {}

GameContext FakeGameContext::context() {
  return {clock_, random_, player_store_, session_, word_lists_, std::chrono::seconds(3), [this] {
            ++state_changes_;
          }};
}

VirtualClock& FakeGameContext::clock() { return clock_; }

PlayerStore& FakeGameContext::player_store() { return player_store_; }

Session& FakeGameContext::session() { return session_; }

WordLists& FakeGameContext::word_lists() { return word_lists_; }

int FakeGameContext::state_changes() const { return state_changes_; }

FakeGame::FakeGame(GameContext context) : context_(std::move(context)) {}

nlohmann::ordered_json FakeGame::get_state() const {
  return json_object({{"serverTime", context_.clock().now()},
                      {"players", context_.player_store().list_players()}});
}

LifecycleStage FakeGame::get_lifecycle_stage() const { return LifecycleStage::lobby; }

JoinPlayerResult FakeGame::join_player(const JoinPlayerPayload& payload) {
  JoinPlayerResult result = context_.player_store().join_player(payload);
  context_.on_state_change();
  return result;
}

std::vector<std::string> FakeGame::get_waiting_on() const { return {}; }

bool FakeGame::remove_player(const std::string& /*player_id*/) { return false; }

StartRoundResult FakeGame::start_round(std::chrono::milliseconds /*duration*/) { return {}; }

GameDefinition fake_definition(std::string id, std::string name) {
  GameDefinition definition;
  definition.id = std::move(id);
  definition.name = std::move(name);
  definition.create = [](const GameContext& context) -> std::unique_ptr<Game> {
    return std::make_unique<FakeGame>(context);
  };
  return definition;
}

}  // namespace lancade::testing
