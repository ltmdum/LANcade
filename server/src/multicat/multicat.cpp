#include "multicat/multicat.hpp"

#include <algorithm>
#include <cstddef>
#include <memory>
#include <optional>
#include <string>
#include <utility>

#include "categoryclashshared/categoryclash-engine.hpp"
#include "categoryclashshared/stores/multi-category-manager.hpp"
#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/stores/category-manager.hpp"
#include "shared/utils/js-string.hpp"
#include "shared/utils/normalize-word.hpp"

namespace lancade {
namespace {

/// How many categories a game starts with, and picks at random when none are chosen.
constexpr std::size_t kDefaultCategoryCount = 3;

}  // namespace

MulticatGame::MulticatGame(GameContext context)
    : CategoryClashEngine(
          std::move(context),
          [](const GameContext& reached,
             CategoryManagerOptions options) -> std::unique_ptr<AnyCategoryManager> {
            return std::make_unique<MultiCategoryManager>(reached.session().categories,
                                                          reached.random(), std::move(options),
                                                          kDefaultCategoryCount);
          }) {}

WordReply MulticatGame::submit_word(const std::string& player_id, const std::string& word,
                                    const std::optional<std::string>& category) {
  WordReply result = CategoryClashEngine::submit_word(player_id, word, category);
  if (result.ok) {
    remember_used_word(context().session(), word);
  }
  return result;
}

std::optional<WordReply> MulticatGame::validate_submission(
    const CategoryClashRound& /*round*/, const std::string& /*player_id*/, const std::string& key,
    const std::string& category, const AcceptedWord* existing_word) const {
  // The engine has refused another player's word, so a word given earlier is the player's own.
  if (existing_word != nullptr &&
      js_to_lower_case(existing_word->category) != js_to_lower_case(category)) {
    return WordReply{.ok = false,
                     .reason = "already_used_by_self",
                     .blocked_word = normalize_word(existing_word->word),
                     .blocked_category = existing_word->category};
  }
  return refuse_if_used_before(context().session(), key);
}

void MulticatGame::prepare_for_new_word(CategoryClashRound& round, const std::string& player_id,
                                        const std::string& category) {
  const std::string category_key = js_to_lower_case(category);
  const auto existing =
      std::ranges::find_if(round.accepted_words, [&](const AcceptedWord& accepted) {
        return accepted.player_id == player_id &&
               js_to_lower_case(accepted.category) == category_key;
      });
  if (existing != round.accepted_words.end()) {
    forget_used_word(context().session(), existing->key);
    round.accepted_words.erase(existing);
  }
}

}  // namespace lancade
