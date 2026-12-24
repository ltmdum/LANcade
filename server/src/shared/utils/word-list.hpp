// The word lists games read, which the server owns.
#pragma once

namespace lancade {

/// The word lists games read, owned by the server and reached through each game's context, in
/// place of Node's module-level cache. LANcade#74 fills them in: the common words compiled in,
/// and `words-5`, `answer-words-5` and `answer-words-9` read from `WORDS_DATA_DIR` the first
/// time a game needs them.
class WordLists {};

}  // namespace lancade
