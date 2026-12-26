// Nine Dash: everyone gets the same nine letter tiles, and spells as many words from them as they
// can.
#pragma once

#include <nlohmann/json.hpp>
#include <optional>
#include <string>

#include "categoryclashshared/categoryclash-engine.hpp"
#include "plugins/types.hpp"
#include "shared/api.hpp"

namespace lancade {

/// Nine Dash, a Category Clash game without categories, played on nine letter tiles dealt from a
/// nine-letter word. A word scores a point a letter, doubled for the source word. A source word
/// isn't dealt twice in a session until every word has been (`ninedash:used-words`).
class NineDashGame final : public CategoryClashEngine {
 public:
  /**
   * @brief A game in the lobby, with no source word yet.
   * @param context What it reaches.
   */
  explicit NineDashGame(GameContext context);

  /// @copydoc CategoryClashEngine::get_state
  /// The round also has its `sourceWord`, null until the first round, shown during play too.
  [[nodiscard]] nlohmann::ordered_json get_state() const override;

 private:
  /// @copydoc CategoryClashEngine::validate_submission
  /// Refuses a word the player already gave (`already_used_by_self`).
  [[nodiscard]] std::optional<WordReply> validate_submission(
      const CategoryClashRound& round, const std::string& player_id, const std::string& key,
      const std::string& category, const AcceptedWord* existing_word) const override;

  /// @copydoc CategoryClashEngine::generate_round_data
  /// Nine letter tiles, jumbled from a source word not dealt yet this session; no letter.
  RoundData generate_round_data() override;

  /// @copydoc CategoryClashEngine::validate_active_word
  /// The round's tiles must spell the word, each used once (`invalid_letters`).
  [[nodiscard]] std::optional<WordReply> validate_active_word(
      const CategoryClashRound& round, const std::string& key,
      const std::string& raw_word) const override;

  /// @copydoc CategoryClashEngine::score_word
  /// A point a letter, doubled for the source word in any case.
  [[nodiscard]] int score_word(const AcceptedWord& word) const override;

  /// The last round's source word, uppercase.
  std::optional<std::string> source_word_;
};

}  // namespace lancade
