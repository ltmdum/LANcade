// Quick Fire: everyone gets the same category and letter, and gives as many words as they can.
#pragma once

#include <optional>
#include <string>

#include "categoryclashshared/categoryclash-engine.hpp"
#include "plugins/types.hpp"
#include "shared/api.hpp"

namespace lancade {

/// Quick Fire, a Category Clash game with one category chosen from the session's, where a
/// player's words accumulate. With No repeat words on, a word accepted in any earlier game of
/// the session is refused.
class QuickFireGame final : public CategoryClashEngine {
 public:
  /**
   * @brief A game in the lobby, on the session's first category.
   * @param context What it reaches.
   */
  explicit QuickFireGame(GameContext context);

  /// @copydoc CategoryClashEngine::submit_word
  /// An accepted word is remembered for No repeat words.
  WordReply submit_word(const std::string& player_id, const std::string& word,
                        const std::optional<std::string>& category) override;

 private:
  /// @copydoc CategoryClashEngine::validate_submission
  /// Refuses a word the player already gave (`already_used_by_self`), then one used in a
  /// previous game (`used_in_previous_game`).
  [[nodiscard]] std::optional<WordReply> validate_submission(
      const CategoryClashRound& round, const std::string& player_id, const std::string& key,
      const std::string& category, const AcceptedWord* existing_word) const override;
};

}  // namespace lancade
