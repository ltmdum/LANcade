// How the Undercover games score a round, and who has won.
#pragma once

#include <optional>
#include <string>
#include <vector>

#include "undercovershared/match.hpp"

namespace lancade {

/// `RoundOutcome`: a round's result, which the game applies.
struct RoundOutcome {
  /// Each participant's points this round, in the round's order.
  UndercoverScores round_points;
  bool winner_is_undercover = false;
  std::string finish_reason;
};

/**
 * @brief Scores a round that ended on the vote. An agent not voted out scores 3. One voted out
 * scores 1 for guessing the word, or each civilian scores 1 if the guess is wrong. Whoever voted
 * for the agent in the last vote round scores 1 more.
 * @param match The round, with its agent.
 * @param scores The totals, to which the round's points are added.
 * @param agent_guessed_correctly Whether the agent, voted out, guessed the word; nullopt when
 * the vote put out a civilian (Node's `agentWasCaught` false, with no guess).
 * @return The outcome.
 */
RoundOutcome compute_round_outcome(const UndercoverMatch& match, UndercoverScores& scores,
                                   std::optional<bool> agent_guessed_correctly);

/**
 * @brief Scores a round that ended on a clue giving away the secret word: the agent scores 2.
 * @param match The round, with its agent.
 * @param scores The totals, to which the round's points are added.
 * @param revealer_id Who gave it away.
 * @return The outcome.
 */
RoundOutcome compute_secret_word_outcome(const UndercoverMatch& match, UndercoverScores& scores,
                                         const std::string& revealer_id);

/**
 * @brief Who has won: of those who have reached the winning score, whoever has the most, all of
 * them on a tie.
 * @param scores The totals.
 * @param winning_score The score that wins.
 * @return The winners' IDs, in the totals' order; empty when nobody has reached it.
 */
[[nodiscard]] std::vector<std::string> check_for_winner(const UndercoverScores& scores,
                                                        int winning_score);

}  // namespace lancade
