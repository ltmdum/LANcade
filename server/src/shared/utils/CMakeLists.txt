target_sources(lancade_server PRIVATE access-key.cpp clock.cpp connection-tracker.cpp
  input-validation.cpp js-number.cpp js-string.cpp json-object.cpp lan-address.cpp lan-addresses.cpp
  letters.cpp locale-compare.cpp normalize-word.cpp random.cpp rate-limiter.cpp
  resolve-bind-addresses.cpp safe-compare.cpp secure-random.cpp security-headers.cpp
  word-letters.cpp word-list.cpp word-similarity.cpp)

# data/words/common-words.json becomes the header shared/utils/common-words.hpp, built in as
# LANcade#24 decided; the other word lists are read from WORDS_DATA_DIR when a game first needs
# them.
lancade_embed_json(${PROJECT_SOURCE_DIR}/../data/words/common-words.json common-words.hpp.in
  shared/utils/common-words.hpp)
