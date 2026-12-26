// Double Bluff, where the API suite can't reach a case: the clues shown for the vote after a
// given random pick.
#include "doubleBluff/doublebluff.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <cstddef>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <vector>

#include "plugins/fake-game.hpp"

namespace lancade {
namespace {

using namespace std::chrono_literals;
using testing::FakeGameContext;

/// A Double Bluff game with Ada, Bo and Cy joined, on the random numbers a test chooses.
struct Lobby {
  FakeGameContext fake;
  std::string ada = fake.player_store().join_player({.name = "Ada"}).player_id;
  std::string bo = fake.player_store().join_player({.name = "Bo"}).player_id;
  std::string cy = fake.player_store().join_player({.name = "Cy"}).player_id;
  DoubleBluffGame game{fake.context()};
};

/**
 * @brief Plays a round to the vote, Ada, Bo and Cy giving their clues in turn in each wave.
 * @param lobby The game.
 * @param first Ada's, Bo's and Cy's first clues.
 * @param second Their second clues.
 * @return Each player's clue shown for the vote, in the order they joined.
 */
std::vector<std::string> shown_clues(Lobby& lobby, const std::vector<std::string>& first,
                                     const std::vector<std::string>& second) {
  lobby.game.start_round(0ms);
  const std::vector<std::string> ids{lobby.ada, lobby.bo, lobby.cy};
  for (const std::string& id : ids) {
    lobby.game.submit_word(id, "REVEAL", std::nullopt);
    lobby.game.submit_word(id, "READY", std::nullopt);
  }
  for (const auto* wave : {&first, &second}) {
    for (std::size_t i = 0; i < ids.size(); ++i) {
      lobby.game.submit_word(ids[i], wave->at(i), std::nullopt);
    }
  }
  const nlohmann::ordered_json state = lobby.game.get_state();
  std::vector<std::string> shown;
  for (const auto& submission : state["match"]["submissions"]) {
    shown.push_back(submission["displayedClue"]);
  }
  return shown;
}

TEST_CASE("A civilian shows their other clue rather than repeat the agent's") {
  // Each pick is the last of the list: Cy is the agent, and each civilian's second clue is picked.
  Lobby lobby{.fake = FakeGameContext({0.75})};

  CHECK(shown_clues(lobby, {"alpha1", "bravo1", "charlie1"}, {"apple1", "apple1", "apple1"}) ==
        std::vector<std::string>{"alpha1", "bravo1", "apple1"});
}

TEST_CASE("The clues picked at random are shown when they show no word twice") {
  // Each pick is the first of the list: Ada is the agent, and each civilian's first clue is picked.
  Lobby lobby{.fake = FakeGameContext({0})};

  CHECK(shown_clues(lobby, {"alpha1", "bravo1", "charlie1"}, {"delta1", "bignew1", "cnew1"}) ==
        std::vector<std::string>{"delta1", "bravo1", "charlie1"});
}

TEST_CASE("Only as many civilians as needed show their other clue to clear a repeat") {
  // Ada is the agent, and each civilian's first clue is picked.
  Lobby lobby{.fake = FakeGameContext({0})};

  CHECK(shown_clues(lobby, {"alpha1", "apple1", "apple1"}, {"delta1", "bravo1", "charlie1"}) ==
        std::vector<std::string>{"delta1", "bravo1", "apple1"});
}

}  // namespace
}  // namespace lancade
