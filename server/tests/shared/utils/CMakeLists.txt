target_sources(lancade_tests PRIVATE clock.test.cpp connection-tracker.test.cpp fake-random.cpp
  js-string.test.cpp json-object.test.cpp lan-address.test.cpp lan-addresses.test.cpp
  locale-compare.test.cpp normalize-word.test.cpp random.test.cpp rate-limiter.test.cpp
  resolve-bind-addresses.test.cpp safe-compare.test.cpp word-letters.test.cpp word-list.test.cpp
  word-similarity.test.cpp)
# The repo's word lists, which word-list.test.cpp and FakeGameContext read.
target_compile_definitions(lancade_tests PRIVATE
  LANCADE_WORDS_DATA_DIR="${PROJECT_SOURCE_DIR}/../data/words")
