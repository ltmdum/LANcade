target_sources(lancade_server PRIVATE access-key.cpp clock.cpp connection-tracker.cpp
  input-validation.cpp js-string.cpp json-object.cpp lan-addresses.cpp letters.cpp
  locale-compare.cpp normalize-word.cpp private-ip.cpp random.cpp rate-limiter.cpp
  resolve-bind-addresses.cpp safe-compare.cpp secure-random.cpp security-headers.cpp
  word-letters.cpp word-list.cpp word-similarity.cpp)

# data/words/common-words.json becomes the header shared/utils/common-words.hpp, built in as
# LANcade#24 decided; the other word lists are read from WORDS_DATA_DIR when a game first needs
# them.
set(LANCADE_COMMON_WORDS_JSON ${PROJECT_SOURCE_DIR}/../data/words/common-words.json)
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS ${LANCADE_COMMON_WORDS_JSON})
file(READ ${LANCADE_COMMON_WORDS_JSON} LANCADE_COMMON_WORDS)
configure_file(common-words.hpp.in ${PROJECT_BINARY_DIR}/generated/shared/utils/common-words.hpp
  @ONLY)
