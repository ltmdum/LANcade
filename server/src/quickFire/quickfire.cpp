#include "quickFire/quickfire.hpp"

#include <memory>
#include <optional>
#include <string>
#include <utility>

#include "categoryclashshared/categoryclash-engine.hpp"
#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/stores/category-manager.hpp"
#include "shared/utils/normalize-word.hpp"

namespace lancade {

QuickFireGame::QuickFireGame(GameContext context)
    : CategoryClashEngine(
          std::move(context),
          [](const GameContext& reached,
             CategoryManagerOptions options) -> std::unique_ptr<AnyCategoryManager> {
            return std::make_unique<CategoryManager>(reached.session().categories, reached.random(),
                                                     std::move(options));
          }) {}

WordReply QuickFireGame::submit_word(const std::string& player_id, const std::string& word,
                                     const std::optional<std::string>& category) {
  WordReply result = CategoryClashEngine::submit_word(player_id, word, category);
  if (result.ok) {
    remember_used_word(context().session(), word);
  }
  return result;
}

std::optional<WordReply> QuickFireGame::validate_submission(
    const CategoryClashRound& /*round*/, const std::string& player_id, const std::string& key,
    const std::string& /*category*/, const AcceptedWord* existing_word) const {
  if (existing_word != nullptr && existing_word->player_id == player_id) {
    return WordReply{.ok = false,
                     .reason = "already_used_by_self",
                     .blocked_word = normalize_word(existing_word->word)};
  }
  return refuse_if_used_before(context().session(), key);
}

}  // namespace lancade
