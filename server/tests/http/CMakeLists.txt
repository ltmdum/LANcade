# fake-client.cpp drives a Connection on fake time and parses its responses with llhttp.
target_sources(lancade_tests PRIVATE connection.test.cpp event-stream.test.cpp fake-client.cpp
  listener.test.cpp request.test.cpp response.test.cpp router.test.cpp)
target_link_libraries(lancade_tests PRIVATE llhttp::llhttp)
