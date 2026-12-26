// Undercover Agent: everyone but the agent sees the secret word, the players take turns giving a
// clue, then vote out whoever they think is the agent.
#pragma once

#include <cstddef>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "undercovershared/match.hpp"
#include "undercovershared/undercover-engine.hpp"

namespace lancade {

/// `UndercoverSubmission`: one player's clues.
struct UndercoverSubmission {
  std::string player_id;
  std::string player_name;
  std::vector<std::string> words;
};

/// Undercover Agent's own keys of `UndercoverAgentMatchState`: whose turn it is, and the clues.
struct UndercoverAgentClues {
  std::vector<std::string> turn_order;
  std::size_t current_turn_index = 0;
  std::optional<std::string> current_turn_player_id = std::nullopt;
  /// Each player's clues, in the order they first gave one.
  std::vector<UndercoverSubmission> submissions;
  /// Always empty: Node never adds to it.
  std::vector<std::string> used_words;
  std::vector<std::string> round_submitted_player_ids;
};

/**
 * @brief Writes a player's clues as JSON.
 * @param json Where.
 * @param submission The clues.
 */
void to_json(nlohmann::ordered_json& json, const UndercoverSubmission& submission);

/// @copydoc to_json(nlohmann::ordered_json&, const UndercoverSubmission&)
void to_json(nlohmann::ordered_json& json, const UndercoverAgentClues& clues);

/// Undercover Agent, on the Undercover engine: the participants give one clue each, in an order
/// shuffled as the clues begin. A clue already given, in any case, is refused, unless it is the
/// secret word, which ends the round with 2 points to the agent.
class UndercoverAgentGame final : public UndercoverEngine {
 public:
  /**
   * @brief A game in the lobby.
   * @param context What it reaches.
   */
  explicit UndercoverAgentGame(GameContext context);

 protected:
  /// @copydoc UndercoverEngine::begin_clues
  void begin_clues() override;

  /// @copydoc UndercoverEngine::submit_clue
  /// Only from the player whose turn it is.
  WordReply submit_clue(const std::string& player_id, const std::string& word) override;

  /// @copydoc UndercoverEngine::waiting_on_clues
  /// The player whose turn it is.
  [[nodiscard]] std::vector<std::string> waiting_on_clues() const override;

  /// @copydoc UndercoverEngine::clear_clues
  void clear_clues() override;

  /// @copydoc UndercoverEngine::show_clues
  void show_clues(UndercoverMatchState& shown) const override;

 private:
  /**
   * @brief Whether a clue has been given already this round.
   * @param word The clue, normalized.
   * @return True when it has, in any case.
   */
  [[nodiscard]] bool is_word_already_submitted(const std::string& word) const;

  /// Passes the turn to the next player, or starts the vote once everyone has given a clue.
  void advance_turn();

  std::vector<std::string> turn_order_;
  std::size_t current_turn_index_ = 0;
  std::optional<std::string> current_turn_player_id_;
  /// Each player's clues, by ID, in the order they first gave one.
  nlohmann::ordered_map<std::string, std::vector<std::string>> submissions_;
  std::vector<std::string> round_submitted_player_ids_;
};

}  // namespace lancade
