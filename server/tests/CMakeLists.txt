# One Catch2 binary for every unit test. tests/ mirrors src/: src/<folder>/<name>.cpp is tested
# in tests/<folder>/<name>.test.cpp, and each folder's CMakeLists.txt adds its files to
# lancade_tests with target_sources and is added below with add_subdirectory.
FetchContent_MakeAvailable(Catch2)
list(APPEND CMAKE_MODULE_PATH ${catch2_SOURCE_DIR}/extras)
include(Catch)

add_executable(lancade_tests create-server.test.cpp)
target_link_libraries(lancade_tests PRIVATE lancade_server Catch2::Catch2WithMain)
target_include_directories(lancade_tests PRIVATE ${CMAKE_CURRENT_SOURCE_DIR})

add_subdirectory(alphabetRace)
add_subdirectory(capi)
add_subdirectory(categoryclashshared)
add_subdirectory(desktop)
add_subdirectory(doubleBluff)
add_subdirectory(fiveLetterWord)
add_subdirectory(http)
add_subdirectory(lastWordStanding)
add_subdirectory(mindMatch)
add_subdirectory(multicat)
add_subdirectory(ninedash)
add_subdirectory(plugins)
add_subdirectory(quickFire)
add_subdirectory(server)
add_subdirectory(shared)
add_subdirectory(telepathy)
add_subdirectory(test-host)
add_subdirectory(tradingExchange)
add_subdirectory(undercoverAgent)
add_subdirectory(undercovershared)

catch_discover_tests(lancade_tests DISCOVERY_MODE PRE_TEST)
