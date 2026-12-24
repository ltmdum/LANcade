// Who holds the Game Master role.
#include "plugins/game-master-role.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <optional>
#include <string>

#include "plugins/presence.hpp"
#include "shared/constants.hpp"
#include "test-host/virtual-clock.hpp"

namespace lancade {
namespace {

/**
 * @brief A role whose keys are `KEY1`, `KEY2`, and so on.
 * @param clock Its clock.
 * @param first_player_game_master Whether the first player may become Game Master.
 * @param handovers Where to count handovers, if anywhere.
 * @return It.
 */
GameMasterRole role_on(const VirtualClock& clock, bool first_player_game_master = false,
                       int* handovers = nullptr) {
  return {clock, [keys = 0]() mutable { return "KEY" + std::to_string(++keys); },
          first_player_game_master,
          [handovers] {
            if (handovers != nullptr) {
              ++*handovers;
            }
          }};
}

const PlayerInfo kAda{.id = "ada", .name = "Ada"};

TEST_CASE("Before a Game Master connects, players may take over only if the first one may") {
  const VirtualClock clock(kClockStart);
  const GameMasterRole first_player = role_on(clock, true);
  GameMasterRole hosted = role_on(clock);

  CHECK(first_player.state(true).available);
  CHECK(!first_player.state(false).available);
  CHECK(!hosted.state(true).available);
  CHECK(hosted.state(true).no_game_master_yet);
  CHECK(hosted.request(kAda).error == "game_master_online");
}

TEST_CASE("With nobody to ask, the first player to ask becomes Game Master at once") {
  const VirtualClock clock(kClockStart);
  int handovers = 0;
  GameMasterRole role = role_on(clock, true, &handovers);

  const auto outcome = role.request(kAda);

  CHECK(handovers == 1);
  CHECK(role.last_handover() == "Ada");
  CHECK(role.is_retired("KEY1"));
  CHECK(role.claim(outcome.token) == "KEY2");
  CHECK(role.key() == "KEY2");
  CHECK(!role.state(true).no_game_master_yet);
}

TEST_CASE("Once the Game Master has been away 20 s, the first to ask takes over 5 s later") {
  VirtualClock clock(kClockStart);
  int handovers = 0;
  GameMasterRole role = role_on(clock, false, &handovers);
  role.heartbeat("page-1", std::nullopt);
  clock.advance(kTakeoverAfter - std::chrono::milliseconds(1));
  CHECK(!role.state(true).available);
  clock.advance(std::chrono::milliseconds(1));
  CHECK(role.state(true).available);

  const auto outcome = role.request(kAda);
  CHECK(role.request({.id = "bo", .name = "Bo"}).error == "already_requested");
  CHECK(role.state(true).request.value_or(PendingTakeover{}).ends_at ==
        clock.now() + kAnswerWithin.count());
  clock.advance(kAnswerWithin - std::chrono::milliseconds(1));
  CHECK(!role.tick());
  CHECK(role.claim(outcome.token) == std::nullopt);
  clock.advance(std::chrono::milliseconds(1));

  CHECK(role.tick());
  CHECK(handovers == 1);
  CHECK(role.claim("someone-else") == std::nullopt);
  CHECK(role.claim(outcome.token) == "KEY2");
  CHECK(role.claim(outcome.token) == std::nullopt);
  CHECK(!role.state(true).request);
}

TEST_CASE("A Game Master who declines keeps the role, and players must wait again") {
  VirtualClock clock(kClockStart);
  GameMasterRole role = role_on(clock);
  role.heartbeat("page-1", std::nullopt);
  clock.advance(kTakeoverAfter);
  const auto outcome = role.request(kAda);

  CHECK(role.answer(false));

  CHECK(!role.answer(true));
  CHECK(role.claim(outcome.token) == std::nullopt);
  CHECK(role.key() == "KEY1");
  CHECK(!role.state(true).available);
}

TEST_CASE("One Game Master page holds the connection until it has been quiet a while") {
  VirtualClock clock(kClockStart);
  GameMasterRole role = role_on(clock);
  role.connect("page-1");
  clock.advance(kOfflineAfter - std::chrono::milliseconds(1));
  role.heartbeat("page-1", std::nullopt);
  clock.advance(kOfflineAfter - std::chrono::milliseconds(1));

  CHECK(role.can_connect("page-1"));
  CHECK(!role.can_connect("page-2"));
  role.disconnect("page-2");
  CHECK(!role.can_connect("page-2"));
  clock.advance(std::chrono::milliseconds(1));
  CHECK(role.can_connect("page-2"));
  role.disconnect("page-1");
  role.connect("page-2");
  CHECK(!role.can_connect("page-1"));
}

TEST_CASE("The Game Master plays as the player their connected page last said") {
  const VirtualClock clock(kClockStart);
  GameMasterRole role = role_on(clock);
  role.connect("page-1");

  CHECK(role.heartbeat("page-1", "ada"));
  CHECK(!role.heartbeat("page-1", "ada"));
  CHECK(!role.heartbeat("page-2", "bo"));
  CHECK(role.player_id() == "ada");
  CHECK(role.heartbeat("page-1", std::nullopt));
  CHECK(role.player_id() == std::nullopt);
}

TEST_CASE("A reset starts the role again as on a fresh start, retiring the key") {
  VirtualClock clock(kClockStart);
  GameMasterRole role = role_on(clock, true);
  role.request(kAda);
  role.connect("page-1");
  role.heartbeat("page-1", "ada");
  clock.advance(kTakeoverAfter);
  const auto pending = role.request({.id = "bo", .name = "Bo"});

  role.reset();

  CHECK(role.is_retired("KEY2"));
  CHECK(role.key() == "KEY3");
  CHECK(role.state(true).available);
  CHECK(role.state(true).no_game_master_yet);
  CHECK(!role.state(true).request);
  CHECK(role.player_id() == std::nullopt);
  CHECK(role.last_handover() == std::nullopt);
  CHECK(role.can_connect("page-2"));
  CHECK(role.claim(pending.token) == std::nullopt);
}

}  // namespace
}  // namespace lancade
