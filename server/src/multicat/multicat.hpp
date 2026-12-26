// Multicat: everyone gets the same letter and several categories, and gives a word for each.
#pragma once

#include <optional>
#include <string>

#include "categoryclashshared/categoryclash-engine.hpp"
#include "plugins/types.hpp"
#include "shared/api.hpp"

namespace lancade {

/// Multicat, a Category Clash game with several categories chosen from the session's, where a
/// player keeps one word for each: a new word for a category replaces theirs. With No repeat
/// words on, a word accepted in any earlier game of the session is refused.
class MulticatGame final : public CategoryClashEngine {
 public:
  /**
   * @brief A game in the lobby, on the session's first three categories.
   * @param context What it reaches.
   */
  explicit MulticatGame(GameContext context);

  /// @copydoc CategoryClashEngine::submit_word
  /// An accepted word is remembered for No repeat words.
  WordReply submit_word(const std::string& player_id, const std::string& word,
                        const std::optional<std::string>& category) override;

 private:
  /// @copydoc CategoryClashEngine::validate_submission
  /// Refuses a word the player gave for another category (`already_used_by_self`), then one
  /// used in a previous game (`used_in_previous_game`).
  [[nodiscard]] std::optional<WordReply> validate_submission(
      const CategoryClashRound& round, const std::string& player_id, const std::string& key,
      const std::string& category, const AcceptedWord* existing_word) const override;

  /// @copydoc CategoryClashEngine::prepare_for_new_word
  /// Takes out the player's word for the category, if any, and No repeat words forgets it.
  void prepare_for_new_word(CategoryClashRound& round, const std::string& player_id,
                            const std::string& category) override;
};

}  // namespace lancade
