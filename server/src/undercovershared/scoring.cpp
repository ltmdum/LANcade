#include "undercovershared/scoring.hpp"

#include <algorithm>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "undercovershared/match.hpp"

namespace lancade {
namespace {

/// A round being scored: the match, and the totals and round's points it adds to.
class Scorer {
 public:
  /**
   * @brief Starts scoring a round: each participant has 0 points this round, and a total (0
   * for anyone without one yet).
   * @param match The round, with its agent.
   * @param scores The totals.
   */
  Scorer(const UndercoverMatch& match, UndercoverScores& scores)
      : match_(&match), scores_(&scores), agent_(match.undercover_player_id.value_or("")) {
    for (const std::string& player_id : match.participants) {
      round_points_[player_id] = 0;
      scores.emplace(player_id, 0);
    }
  }

  /**
   * @brief The agent's ID.
   * @return It.
   */
  [[nodiscard]] const std::string& agent() const { return agent_; }

  /**
   * @brief Gives a player their points this round.
   * @param player_id The player.
   * @param points The points.
   */
  void award(const std::string& player_id, int points) {
    (*scores_)[player_id] += points;
    round_points_[player_id] = points;
  }

  /// Gives 1 more point to each player who voted for the agent.
  void award_correct_voters() {
    for (const UndercoverVote& vote : match_->current_votes) {
      if (vote.target_player_id == agent()) {
        (*scores_)[vote.player_id] += 1;
        round_points_[vote.player_id] += 1;
      }
    }
  }

  /**
   * @brief The outcome.
   * @param winner_is_undercover Whether the agent won the round.
   * @param finish_reason Why the round ended.
   * @return It.
   */
  [[nodiscard]] RoundOutcome outcome(bool winner_is_undercover, std::string finish_reason) const {
    return {.round_points = round_points_,
            .winner_is_undercover = winner_is_undercover,
            .finish_reason = std::move(finish_reason)};
  }

 private:
  const UndercoverMatch* match_;
  UndercoverScores* scores_;
  /// The agent, chosen as the round starts.
  std::string agent_;
  UndercoverScores round_points_;
};

}  // namespace

RoundOutcome compute_round_outcome(const UndercoverMatch& match, UndercoverScores& scores,
                                   std::optional<bool> agent_guessed_correctly) {
  Scorer scorer(match, scores);
  if (!agent_guessed_correctly) {
    scorer.award(scorer.agent(), 3);
    scorer.award_correct_voters();
    return scorer.outcome(true, "wrong_vote");
  }
  if (*agent_guessed_correctly) {
    scorer.award(scorer.agent(), 1);
    scorer.award_correct_voters();
    return scorer.outcome(true, "agent_final_guess_correct");
  }
  for (const std::string& player_id : match.participants) {
    if (player_id != scorer.agent()) {
      scorer.award(player_id, 1);
    }
  }
  scorer.award_correct_voters();
  return scorer.outcome(false, "agent_final_guess_wrong");
}

RoundOutcome compute_secret_word_outcome(const UndercoverMatch& match, UndercoverScores& scores,
                                         const std::string& revealer_id) {
  Scorer scorer(match, scores);
  scorer.award(scorer.agent(), 2);
  return scorer.outcome(
      true, revealer_id == scorer.agent() ? "agent_found_word" : "civilian_revealed_word");
}

std::vector<std::string> check_for_winner(const UndercoverScores& scores, int winning_score) {
  int top = winning_score;
  for (const auto& [player_id, score] : scores) {
    top = std::max(top, score);
  }
  std::vector<std::string> winners;
  for (const auto& [player_id, score] : scores) {
    if (score == top) {
      winners.push_back(player_id);
    }
  }
  return winners;
}

}  // namespace lancade
