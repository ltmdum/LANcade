# lancade-test-server: the desktop program on a virtual clock, with POST /__test/clock as an extra
# route. The API suite runs it as LANCADE_SERVER; no shipped build links lancade_test_host.
add_library(lancade_test_host STATIC clock-route.cpp virtual-clock.cpp)
target_include_directories(lancade_test_host PUBLIC ${PROJECT_SOURCE_DIR})
target_link_libraries(lancade_test_host PUBLIC lancade_server)

add_executable(lancade-test-server main.cpp)
target_link_libraries(lancade-test-server PRIVATE lancade_test_host lancade_host_program)
