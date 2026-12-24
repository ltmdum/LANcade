// The contract every game implements, and what it reaches through its context.
#include "plugins/types.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>

#include "plugins/fake-game.hpp"
#include "shared/api.hpp"
#include "test-host/virtual-clock.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;

TEST_CASE("A game with only the required methods refuses words and votes, and has no others") {
  testing::FakeGameContext fake;
  testing::FakeGame game(fake.context());
  const nlohmann::ordered_json nothing;

  const WordReply word = game.submit_word("p1", "cat", std::nullopt);
  const GameReply votes = game.submit_votes("p1", nothing);

  CHECK_FALSE(word.ok);
  CHECK(word.reason == "not_supported");
  CHECK_FALSE(votes.ok);
  CHECK(votes.reason == "not_supported");
  CHECK_FALSE(game.finish_round("p1", 1).has_value());
  CHECK_FALSE(game.select_category("Animals").has_value());
  CHECK_FALSE(game.select_random_category().has_value());
  CHECK_FALSE(game.select_categories({"Animals"}).has_value());
  CHECK_FALSE(game.select_random_categories(2).has_value());
  CHECK_FALSE(game.add_category("Birds").has_value());
  CHECK_FALSE(game.end_game().has_value());
  CHECK_FALSE(game.handle_action("p1", nothing).has_value());
  CHECK_FALSE(game.update_settings(nothing).has_value());
  CHECK_FALSE(game.get_olympics_result().has_value());
}

TEST_CASE("A game reaches the clock, random source, stores, word lists and grace via its context") {
  testing::FakeGameContext fake({0.75});
  const GameContext context = fake.context();
  testing::FakeGame game(context);

  fake.clock().advance(250ms);
  const JoinPlayerResult ada = game.join_player({.name = "Ada"});

  CHECK(game.get_state().dump() == R"({"serverTime":)" + std::to_string(kClockStart + 250) +
                                       R"(,"players":[{"id":")" + ada.player_id +
                                       R"(","name":"Ada"}]})");
  CHECK(fake.state_changes() == 1);
  CHECK(context.random().next() == 0.75);
  CHECK(&context.player_store() == &fake.player_store());
  CHECK(&context.session() == &fake.session());
  CHECK(&context.word_lists() == &fake.word_lists());
  CHECK(context.client_grace() == 3000ms);
}

}  // namespace
}  // namespace lancade
