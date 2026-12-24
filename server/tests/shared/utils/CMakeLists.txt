target_sources(lancade_tests PRIVATE access-key.test.cpp clock.test.cpp fake-random.cpp
  json-object.test.cpp lan-addresses.test.cpp locale-compare.test.cpp private-ip.test.cpp
  normalize-word.test.cpp random.test.cpp resolve-bind-addresses.test.cpp safe-compare.test.cpp
  word-letters.test.cpp word-list.test.cpp word-similarity.test.cpp)
# The repo's word lists, which word-list.test.cpp and FakeGameContext read.
target_compile_definitions(lancade_tests PRIVATE
  LANCADE_WORDS_DATA_DIR="${PROJECT_SOURCE_DIR}/../data/words")
