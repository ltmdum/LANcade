target_sources(lancade_tests PRIVATE api.test.cpp constants.test.cpp olympics.test.cpp
  types.test.cpp)
target_compile_definitions(lancade_tests PRIVATE
  LANCADE_CONSTANTS_JSON="${LANCADE_CONSTANTS_JSON}"
  LANCADE_MEDAL_CASES_JSON="${PROJECT_SOURCE_DIR}/../shared/medal-cases.json")

add_subdirectory(stores)
add_subdirectory(utils)
