// Quick Fire, a Category Clash game.
#include "quickFire/quickfire.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <nlohmann/json.hpp>
#include <string>

#include "plugins/fake-game.hpp"
#include "shared/api.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/stores/session-store.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;
using testing::FakeGameContext;

TEST_CASE(
    "Quick Fire refuses a word accepted in an earlier game of the session, unless reused "
    "words are allowed") {
  // Every round's letter is A.
  FakeGameContext fake({0.0});
  const std::string ada = fake.player_store().join_player({.name = "Ada"}).player_id;
  QuickFireGame first(fake.context());
  first.start_round(60s);
  REQUIRE(first.submit_word(ada, "Apple", std::nullopt).ok);

  QuickFireGame second(fake.context());
  second.start_round(60s);
  const WordReply refused = second.submit_word(ada, "APPLE", std::nullopt);
  fake.session().word_reuse = false;

  CHECK(nlohmann::ordered_json(refused) ==
        nlohmann::ordered_json{
            {"ok", false}, {"reason", "used_in_previous_game"}, {"blockedWord", "apple"}});
  CHECK(second.submit_word(ada, "apple", std::nullopt).ok);
}

TEST_CASE("A custom category is offered in every later game of the session, until it resets") {
  FakeGameContext fake;
  const auto categories = [&fake] {
    return QuickFireGame(fake.context()).get_state()["settings"]["categories"];
  };
  const nlohmann::ordered_json built_in = categories();

  const auto added = QuickFireGame(fake.context()).add_category("Volcanoes");
  REQUIRE((added && added->ok));
  const nlohmann::ordered_json with_custom = categories();
  fake.session() = Session{};

  CHECK(with_custom.back() == "Volcanoes");
  CHECK(with_custom.size() == built_in.size() + 1);
  CHECK(categories() == built_in);
}

TEST_CASE("Quick Fire has no podium before its results") {
  FakeGameContext fake;
  const QuickFireGame game(fake.context());

  CHECK_FALSE(game.get_olympics_result().has_value());
}

}  // namespace
}  // namespace lancade
