target_sources(lancade_tests PRIVATE constants.test.cpp)
target_compile_definitions(lancade_tests PRIVATE
  LANCADE_CONSTANTS_JSON="${LANCADE_CONSTANTS_JSON}")

add_subdirectory(utils)
