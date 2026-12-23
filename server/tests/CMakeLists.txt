# One Catch2 binary for every unit test. tests/ mirrors src/: src/<folder>/<name>.cpp is tested
# in tests/<folder>/<name>.test.cpp, and each folder's CMakeLists.txt adds its files to
# lancade_tests with target_sources and is added below with add_subdirectory.
FetchContent_MakeAvailable(Catch2)
list(APPEND CMAKE_MODULE_PATH ${catch2_SOURCE_DIR}/extras)
include(Catch)

add_executable(lancade_tests dependencies.test.cpp)
target_link_libraries(lancade_tests PRIVATE lancade_server Catch2::Catch2WithMain)

catch_discover_tests(lancade_tests DISCOVERY_MODE PRE_TEST)
