// Double Bluff, where the API suite can't reach a case: the clues shown for the vote after a
// given random pick.
#include "doubleBluff/doublebluff.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <cstddef>
#include <nlohmann/json.hpp>
#include <optional>
#include <set>
#include <string>
#include <utility>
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
 * @brief Plays a round to the vote, the players giving their clues in turn in each wave.
 * @param game The game.
 * @param ids The players, in the order they joined.
 * @param first Their first clues.
 * @param second Their second clues.
 * @return Each player's clue shown for the vote, in the order they joined.
 */
std::vector<std::string> shown_clues(DoubleBluffGame& game, const std::vector<std::string>& ids,
                                     const std::vector<std::string>& first,
                                     const std::vector<std::string>& second) {
  game.start_round(0ms);
  for (const std::string& id : ids) {
    game.submit_word(id, "REVEAL", std::nullopt);
    game.submit_word(id, "READY", std::nullopt);
  }
  for (const auto* wave : {&first, &second}) {
    for (std::size_t i = 0; i < ids.size(); ++i) {
      game.submit_word(ids[i], wave->at(i), std::nullopt);
    }
  }
  const nlohmann::ordered_json state = game.get_state();
  std::vector<std::string> shown;
  for (const auto& submission : state["match"]["submissions"]) {
    shown.push_back(submission["displayedClue"]);
  }
  return shown;
}

/**
 * @brief Plays a round to the vote, Ada, Bo and Cy giving their clues in turn in each wave.
 * @param lobby The game.
 * @param first Ada's, Bo's and Cy's first clues.
 * @param second Their second clues.
 * @return Each player's clue shown for the vote, in the order they joined.
 */
std::vector<std::string> shown_clues(Lobby& lobby, const std::vector<std::string>& first,
                                     const std::vector<std::string>& second) {
  return shown_clues(lobby.game, {lobby.ada, lobby.bo, lobby.cy}, first, second);
}

/**
 * @brief The clues shown when an agent and some civilians play a round, every random pick the
 * first: the agent joins first, and each civilian's first clue is picked. The first two
 * civilians' first clues are the same; every other clue differs.
 * @param civilians How many civilians play.
 * @param flipped The civilians, from 0, whose other clue the search shows.
 * @return Each player's clue shown, and the clues Node shows.
 */
std::pair<std::vector<std::string>, std::vector<std::string>> crowd_clues(
    std::size_t civilians, const std::set<std::size_t>& flipped) {
  FakeGameContext fake({0});
  std::vector<std::string> ids;
  std::vector<std::string> first{"agent1"};
  std::vector<std::string> second{"agent2"};
  std::vector<std::string> expected{"agent2"};
  for (std::size_t i = 0; i <= civilians; ++i) {
    ids.push_back(fake.player_store().join_player({.name = "P" + std::to_string(i)}).player_id);
  }
  for (std::size_t i = 0; i < civilians; ++i) {
    first.push_back(i < 2 ? "apple1" : "first" + std::to_string(i));
    second.push_back("second" + std::to_string(i));
    expected.push_back(flipped.contains(i) ? second.back() : first.back());
  }
  DoubleBluffGame game{fake.context()};
  return {shown_clues(game, ids, first, second), expected};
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

TEST_CASE("From 31 civilians the clues shown are Node's, whose 32-bit masks wrap") {
  // What Node 20 shows. `1 << 31` is negative: no set of civilians is tried, and the repeat stays.
  const auto [shown_31, node_31] = crowd_clues(31, {});
  CHECK(shown_31 == node_31);
  // `1 << 33` is 2: only the first civilian is tried, and `mask >> 32` flips the 33rd with them.
  const auto [shown_33, node_33] = crowd_clues(33, {0, 32});
  CHECK(shown_33 == node_33);
}

}  // namespace
}  // namespace lancade
