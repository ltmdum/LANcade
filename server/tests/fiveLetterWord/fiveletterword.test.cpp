// 5 Letter Word, where the API suite doesn't reach: the podium before the round is over and
// with three solvers, guesses from outside the round, ejections, and settings out of range.
#include "fiveLetterWord/fiveletterword.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <nlohmann/json.hpp>
#include <string>
#include <vector>

#include "http/fake-files.hpp"
#include "plugins/fake-game.hpp"
#include "shared/utils/word-list.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;
using testing::FakeGameContext;

/// Word lists whose only secret word is APPLE.
class AppleWords {
 public:
  /**
   * @brief Gives a context the lists, before a game is created on it.
   * @param fake The context.
   */
  explicit AppleWords(FakeGameContext& fake) {
    files_.add("w/words-5.json", R"(["APPLE", "BERRY"])");
    files_.add("w/answer-words-5.json", R"(["APPLE"])");
    fake.word_lists() = WordLists(files_, "w");
  }

 private:
  http::testing::FakeFiles files_;
};

TEST_CASE("5 Letter Word has no podium before its round is over") {
  FakeGameContext fake;
  const AppleWords words(fake);
  fake.player_store().join_player({.name = "Ada"});
  FiveLetterWordGame game(fake.context());
  game.start_round(60s);

  CHECK_FALSE(game.get_olympics_result().has_value());
}

TEST_CASE("5 Letter Word's podium is the first three to solve it") {
  FakeGameContext fake;
  const AppleWords words(fake);
  std::vector<std::string> ids;
  for (const char* name : {"Ada", "Bo", "Cy"}) {
    ids.push_back(fake.player_store().join_player({.name = name}).player_id);
  }
  FiveLetterWordGame game(fake.context());
  game.start_round(60s);

  game.submit_word(ids[1], "APPLE", std::nullopt);
  game.submit_word(ids[2], "APPLE", std::nullopt);
  game.submit_word(ids[0], "APPLE", std::nullopt);

  // Once everyone has solved it, the round is over without waiting out the grace period.
  CHECK(game.get_state()["match"]["state"] == "finished");
  const auto result = game.get_olympics_result();
  CHECK(
      (result && result->podium == std::vector<std::vector<std::string>>{{"Bo"}, {"Cy"}, {"Ada"}}));
  CHECK((result && result->player_count == 3));
}

TEST_CASE("Only the round's players guess in 5 Letter Word") {
  FakeGameContext fake;
  const AppleWords words(fake);
  fake.player_store().join_player({.name = "Ada"});
  FiveLetterWordGame game(fake.context());
  game.start_round(60s);
  const std::string late = game.join_player({.name = "Bo"}).player_id;

  CHECK(game.submit_word(late, "BERRY", std::nullopt).reason == "not_player");
  // The Game Master may send a word without being a player.
  CHECK(game.submit_word("game-master", "BERRY", std::nullopt).reason == "not_player");
}

TEST_CASE("Ejecting a player never ends 5 Letter Word's round") {
  FakeGameContext fake;
  const AppleWords words(fake);
  fake.player_store().join_player({.name = "Ada"});
  const std::string bo = fake.player_store().join_player({.name = "Bo"}).player_id;
  FiveLetterWordGame game(fake.context());
  game.start_round(60s);
  fake.player_store().remove_player(bo);

  CHECK_FALSE(game.remove_player(bo));
  CHECK(game.get_state()["match"]["state"] == "active");
}

TEST_CASE("5 Letter Word ignores settings the Game Master may not set") {
  FakeGameContext fake;
  const AppleWords words(fake);
  FiveLetterWordGame game(fake.context());

  for (const auto& settings :
       {nlohmann::ordered_json{{"hardMode", 2}, {"gracePeriodSeconds", "30"}},
        nlohmann::ordered_json{{"gracePeriodSeconds", 20.5}},
        nlohmann::ordered_json{{"gracePeriodSeconds", 14}},
        nlohmann::ordered_json{{"gracePeriodSeconds", 301}}}) {
    const auto reply = game.update_settings(settings);
    CHECK((reply && reply->ok));
  }

  CHECK(game.get_state()["gameSettings"] ==
        nlohmann::ordered_json{{"hardMode", 0}, {"gracePeriodSeconds", 60}});
}

}  // namespace
}  // namespace lancade
