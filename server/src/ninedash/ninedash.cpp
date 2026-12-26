#include "ninedash/ninedash.hpp"

#include <memory>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "categoryclashshared/categoryclash-engine.hpp"
#include "ninedash/grid.hpp"
#include "ninedash/word-source.hpp"
#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/stores/category-manager.hpp"
#include "shared/utils/json-object.hpp"
#include "shared/utils/normalize-word.hpp"
#include "shared/utils/word-letters.hpp"
#include "undercovershared/words.hpp"

namespace lancade {
namespace {

/// Where the session remembers the source words dealt.
constexpr std::string_view kUsedWordsKey = "ninedash:used-words";

}  // namespace

NineDashGame::NineDashGame(GameContext context)
    : CategoryClashEngine(
          std::move(context),
          [](const GameContext& reached,
             CategoryManagerOptions options) -> std::unique_ptr<AnyCategoryManager> {
            return std::make_unique<CategoryManager>(reached.random(), std::move(options));
          },
          /*categoryless=*/true) {}

nlohmann::ordered_json NineDashGame::get_state() const {
  nlohmann::ordered_json state = CategoryClashEngine::get_state();
  state["round"]["sourceWord"] = nullable(source_word_);
  return state;
}

std::optional<WordReply> NineDashGame::validate_submission(
    const CategoryClashRound& /*round*/, const std::string& /*player_id*/,
    const std::string& /*key*/, const std::string& /*category*/,
    const AcceptedWord* existing_word) const {
  // The engine has refused another player's word, so a word given before is the player's own.
  if (existing_word != nullptr) {
    return WordReply{.ok = false,
                     .reason = "already_used_by_self",
                     .blocked_word = normalize_word(existing_word->word)};
  }
  return std::nullopt;
}

RoundData NineDashGame::generate_round_data() {
  std::vector<std::string>& used = context().session().remembered[std::string(kUsedWordsKey)];
  const std::string word =
      select_random_word(load_nine_letter_words(context().word_lists()), used, context().random());
  used.push_back(word);
  Grid grid = generate_grid(word, context().random());
  source_word_ = std::move(grid.word);
  return {.letter = std::nullopt, .letters = std::move(grid.letters)};
}

std::optional<WordReply> NineDashGame::validate_active_word(const CategoryClashRound& round,
                                                            const std::string& key,
                                                            const std::string& /*raw_word*/) const {
  if (!can_form_word_from_tiles(key, round.letters.value_or(std::vector<std::string>{}))) {
    return WordReply{.ok = false, .reason = "invalid_letters"};
  }
  return std::nullopt;
}

int NineDashGame::score_word(const AcceptedWord& word) const {
  const auto base = static_cast<int>(word.word.size());
  return word.key == source_word_ ? base * 2 : base;
}

}  // namespace lancade
