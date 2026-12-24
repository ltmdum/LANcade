target_sources(lancade_tests PRIVATE category-manager.test.cpp player-store.test.cpp
  session-store.test.cpp)
target_compile_definitions(lancade_tests PRIVATE
  LANCADE_CATEGORIES_JSON="${PROJECT_SOURCE_DIR}/../data/categories.json")
