#include "undercovershared/words.hpp"

#include <functional>
#include <set>
#include <string>
#include <string_view>
#include <vector>

#include "shared/utils/random.hpp"
#include "shared/utils/word-list.hpp"

namespace lancade {

std::string select_random_word(const std::vector<std::string>& words,
                               std::vector<std::string>& used_words, Random& random) {
  const std::set<std::string_view, std::less<>> used(used_words.begin(), used_words.end());
  std::vector<std::string> available;
  for (const std::string& word : words) {
    if (!used.contains(word)) {
      available.push_back(word);
    }
  }
  if (available.empty()) {
    used_words.clear();
    return pick_random_word(words, random);
  }
  return pick_random_word(available, random);
}

}  // namespace lancade
