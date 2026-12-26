// Undercover Agent: Double Bluff: everyone but the agent sees the secret word, each player gives
// two clues in two waves, one of each pair is shown, then the players vote out whoever they think
// is the agent.
#pragma once

#include <map>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "undercovershared/match.hpp"
#include "undercovershared/undercover-engine.hpp"

namespace lancade {

/// `DoubleBluffSubmission`: one player's clues, as shown.
struct DoubleBluffSubmission {
  std::string player_id;
  std::string player_name;
  /// The shown clue during the round; both clues once it is over (the agent's second only).
  std::vector<std::string> clues;
  /// The clue shown for the vote; nullopt until then.
  std::optional<std::string> displayed_clue = std::nullopt;
};

/// Double Bluff's own keys of `DoubleBluffMatchState`: the clues.
struct DoubleBluffClues {
  /// The civilians' first clues, shuffled, shown to the agent in the second wave.
  std::vector<std::string> first_clues;
  /// Each participant who has given a clue, in the order they joined.
  std::vector<DoubleBluffSubmission> submissions;
  /// Who has given a clue this wave, in the order they gave it.
  std::vector<std::string> submitted_player_ids;
};

/**
 * @brief Writes a player's clues as JSON.
 * @param json Where.
 * @param submission The clues.
 */
void to_json(nlohmann::ordered_json& json, const DoubleBluffSubmission& submission);

/// @copydoc to_json(nlohmann::ordered_json&, const DoubleBluffSubmission&)
void to_json(nlohmann::ordered_json& json, const DoubleBluffClues& clues);

/// Double Bluff, on the Undercover engine: every participant gives a first clue, in any order;
/// the agent then sees the civilians' first clues, and everyone gives a second clue, which can't
/// repeat their own first or, from the agent, a civilian's. The vote shows one clue a player: the
/// agent's second, and either of a civilian's, picked at random but avoiding a word shown twice.
/// The secret word as a clue ends the round with 2 points to the agent.
class DoubleBluffGame final : public UndercoverEngine {
 public:
  /**
   * @brief A game in the lobby.
   * @param context What it reaches.
   */
  explicit DoubleBluffGame(GameContext context);

 protected:
  /// @copydoc UndercoverEngine::begin_clues
  void begin_clues() override;

  /// @copydoc UndercoverEngine::submit_clue
  /// One a wave, from each participant.
  WordReply submit_clue(const std::string& player_id, const std::string& word) override;

  /// @copydoc UndercoverEngine::waiting_on_clues
  /// Those who haven't given this wave's clue.
  [[nodiscard]] std::vector<std::string> waiting_on_clues() const override;

  /// @copydoc UndercoverEngine::clear_clues
  void clear_clues() override;

  /// @copydoc UndercoverEngine::show_clues
  void show_clues(UndercoverMatchState& shown) const override;

 private:
  /**
   * @brief A first-wave clue: any word, the same as another player's too.
   * @param player_id Who gave it, a participant who hasn't yet this wave.
   * @param word The clue.
   * @return Accepted.
   */
  WordReply submit_first_clue(const std::string& player_id, const std::string& word);

  /**
   * @brief A second-wave clue, which can't repeat the player's own first clue or, from the
   * agent, a civilian's first clue, unless it is the secret word.
   * @param player_id Who gave it, a participant who hasn't yet this wave.
   * @param word The clue.
   * @return Accepted, or `duplicate_first_clue`.
   */
  WordReply submit_second_clue(const std::string& player_id, const std::string& word);

  /**
   * @brief Whether a second clue repeats one of the first clues it may not.
   * @param player_id Who gave it.
   * @param word The clue, normalized.
   * @return True when it repeats the player's own first clue or, from the agent, one of the
   * civilians' first clues shown to them.
   */
  [[nodiscard]] bool repeats_first_clue(const std::string& player_id,
                                        const std::string& word) const;

  /// Picks the clue each player shows for the vote: the agent's second clue, and one of each
  /// civilian's two at random, showing a civilian's other clue where that avoids a word shown
  /// twice.
  void build_displayed_clues();

  /**
   * @brief Whether everyone may see both clues of each player: from the vote until the round
   * is over.
   * @return True when they may.
   */
  [[nodiscard]] bool should_expose_all_clues() const;

  /**
   * @brief Each participant's clues, as everyone sees them.
   * @return One for each participant who has given a clue.
   */
  [[nodiscard]] std::vector<DoubleBluffSubmission> public_submissions() const;

  /// The clue wave: 1 or 2 while clues are given, 0 before.
  int clue_phase_ = 0;
  /// Each participant's clue in each wave, and the one shown, by ID.
  std::map<std::string, std::string> first_submissions_;
  std::map<std::string, std::string> second_submissions_;
  std::map<std::string, std::string> displayed_clues_;
  std::vector<std::string> first_clues_;
  std::vector<std::string> submitted_player_ids_;
};

}  // namespace lancade
