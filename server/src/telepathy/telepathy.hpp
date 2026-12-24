// Telepathy: everyone is dealt numbered cards, and together they place them in order without
// talking. Each level is a round.
#pragma once

#include <chrono>
#include <cstdint>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/types.hpp"

namespace lancade {

/// `TelepathyGameState['phase']`: where the game is.
enum class TelepathyPhase : std::uint8_t { idle, playing, round_complete, lost, won };

/// Each player's hand, by ID, in the order they were dealt.
using TelepathyHands = nlohmann::ordered_map<std::string, std::vector<int>>;

/// `TelepathyLossDetails`: who lost the level by placing a card while someone held a lower one.
struct TelepathyLossDetails {
  std::string placed_by_player_id;
  /// The name of the player who placed the card, even if they have since been ejected.
  std::string placed_by_name;
  int placed_card = 0;
  std::string blocked_by_player_id;
  /// The name of the player holding the lower card, even if they have since been ejected.
  std::string blocked_by_name;
  int blocked_card = 0;
  int round = 0;
};

/// `TelepathyGameState`: the level, as everyone sees it.
struct TelepathyGameState {
  TelepathyPhase phase = TelepathyPhase::idle;
  int round = 1;
  int target_round = 1;
  std::optional<int> last_placed = std::nullopt;
  int total_placed = 0;
  int total_cards_in_round = 0;
  /// Each player's hand while a level is played; nullopt otherwise.
  std::optional<TelepathyHands> hands = std::nullopt;
  std::optional<TelepathyLossDetails> loss_details = std::nullopt;
};

/**
 * @brief Writes the loss as JSON, in the order Node sends it.
 * @param json Where.
 * @param details The loss.
 */
void to_json(nlohmann::ordered_json& json, const TelepathyLossDetails& details);

/**
 * @brief Writes the level as JSON.
 * @param json Where.
 * @param state The level.
 */
void to_json(nlohmann::ordered_json& json, const TelepathyGameState& state);

/// Telepathy. A level deals each player as many cards as the level's number, from a deck of 1
/// to 100; the players place their lowest cards one at a time, and lose the level if anyone
/// still holds a lower card. A level complete deals the next one up, a level lost the one below,
/// and the game is won once the final level, the highest the deck can deal everyone, is
/// complete. It never waits on anyone: holding a card is part of play.
class TelepathyGame final : public Game {
 public:
  /**
   * @brief A game in the lobby.
   * @param context What it reaches.
   */
  explicit TelepathyGame(GameContext context);

  /// @copydoc Game::get_state
  [[nodiscard]] nlohmann::ordered_json get_state() const override;

  /// @copydoc Game::get_lifecycle_stage
  [[nodiscard]] LifecycleStage get_lifecycle_stage() const override;

  /// @copydoc Game::join_player
  /// Players only ever join between levels or outside a game, so they are dealt in from the
  /// next level.
  JoinPlayerResult join_player(const JoinPlayerPayload& payload) override;

  /// @copydoc Game::get_waiting_on
  [[nodiscard]] std::vector<std::string> get_waiting_on() const override;

  /// @copydoc Game::remove_player
  /// Nothing to drop: each level deals from the players who remain.
  bool remove_player(const std::string& player_id) override;

  /// @copydoc Game::start_round
  /// Deals the starting level, no higher than the final level; it needs 2 players.
  StartRoundResult start_round(std::chrono::milliseconds duration) override;

  /// @copydoc Game::handle_action
  /// `place` places the player's lowest card; `progress` deals the next level once one is over.
  std::optional<GameReply> handle_action(const std::string& player_id,
                                         const nlohmann::ordered_json& action) override;

  /// @copydoc Game::update_settings
  /// `startingRound`, a number, sets the level the game starts at (at least 1).
  std::optional<GameReply> update_settings(const nlohmann::ordered_json& settings) override;

  /// @copydoc Game::end_game
  /// Back in the lobby at level 1, keeping the starting level.
  std::optional<GameReply> end_game() override;

 private:
  /**
   * @brief The level the game starts at: the one the Game Master set, or one that suits the
   * number of players.
   * @return It, as JavaScript holds it.
   */
  [[nodiscard]] double starting_round() const;

  /**
   * @brief The final level: the highest at which every player can be dealt that many cards
   * from the deck. Players may join between levels, so it is worked out at every deal.
   * @return It.
   */
  [[nodiscard]] int compute_target_round() const;

  /**
   * @brief Deals a level: shuffles the deck and deals each player, in name order, that many
   * cards while the deck lasts, each hand sorted.
   * @param round The level.
   */
  void deal(int round);

  /**
   * @brief Places a player's lowest card, losing the level if someone else holds a lower one.
   * @param player_id The player.
   * @return Done, or `not_playing`, `no_cards` or `round_lost`.
   */
  GameReply place(const std::string& player_id);

  /**
   * @brief Deals the next level once one is over: one up after it is complete, one down after
   * it is lost, never below 1 or above the final level.
   * @return Done, or `not_lost`.
   */
  GameReply progress();

  GameContext context_;
  TelepathyGameState state_;
  /// Every hand, kept while not shown.
  TelepathyHands hands_;
  /// The level the Game Master set, if they have.
  std::optional<double> starting_round_;
};

}  // namespace lancade
