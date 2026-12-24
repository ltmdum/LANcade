// What a session remembers between games, until it resets.
#pragma once

#include <functional>
#include <map>
#include <optional>
#include <set>
#include <string>
#include <vector>

#include "shared/olympics.hpp"
#include "shared/stores/categories.hpp"

namespace lancade {

/// What a session remembers between games: the medals, No repeat words, the custom categories
/// and each game's own lists. A reset starts a fresh one: `session = Session{}`.
struct Session {
  /// The medals won this session, by player name; nullopt until a game first records medals.
  std::optional<MedalTally> medal_tally = std::nullopt;
  /// No repeat words: whether words used in previous games may be used again.
  bool word_reuse = true;
  /// The words used in previous games, for No repeat words.
  std::set<std::string, std::less<>> used_words;
  /// Each game's own remembered list, by the game's key, such as `ninedash:used-words`,
  /// `fiveletterword:used-words` or `mindmatch:used-prompts` (prompt ids written as text).
  std::map<std::string, std::vector<std::string>, std::less<>> remembered;
  /// The categories every category game offers: the built-in ones, then the custom ones added
  /// this session (Node's module-level `categories`, which `clearCustomCategories` cut back).
  std::vector<std::string> categories = built_in_categories();
};

}  // namespace lancade
