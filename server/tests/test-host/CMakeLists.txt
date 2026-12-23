target_sources(lancade_tests PRIVATE clock-route.test.cpp virtual-clock.test.cpp)
target_link_libraries(lancade_tests PRIVATE lancade_test_host)
