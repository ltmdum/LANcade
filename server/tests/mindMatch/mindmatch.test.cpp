// Mind Match, where the API suite can't reach: the podium before a win, and a session that has
// used every prompt.
#include "mindMatch/mindmatch.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <nlohmann/json.hpp>
#include <string>
#include <vector>

#include "mindMatch/prompts.hpp"
#include "plugins/fake-game.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;
using testing::FakeGameContext;

TEST_CASE("Mind Match has no podium before anyone has won") {
  FakeGameContext fake;
  const MindMatchGame game(fake.context());

  CHECK_FALSE(game.get_olympics_result().has_value());
}

TEST_CASE("Mind Match picks from every prompt again once the session has used them all") {
  // A random 0 picks the first prompt of those it picks from.
  FakeGameContext fake({0.0});
  std::vector<std::string>& used = fake.session().remembered["mindmatch:used-prompts"];
  for (const MindMatchPrompt& prompt : kMindMatchPrompts) {
    used.push_back(std::to_string(prompt.id));
  }
  MindMatchGame game(fake.context());

  game.start_round(60s);

  CHECK(game.get_state()["round"]["prompt"] ==
        nlohmann::ordered_json{{"id", 1}, {"text", "body"}, {"blankPosition", "before"}});
  CHECK(fake.session().remembered["mindmatch:used-prompts"] == std::vector<std::string>{"1"});
}

}  // namespace
}  // namespace lancade
