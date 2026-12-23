# fake-client.cpp drives a Connection on fake time and parses its responses with llhttp;
# fake-files.cpp is a file source in memory.
target_sources(lancade_tests PRIVATE connection.test.cpp event-stream.test.cpp fake-client.cpp
  fake-files.cpp file-response.test.cpp file-source.test.cpp listener.test.cpp request.test.cpp
  response.test.cpp router.test.cpp)
target_link_libraries(lancade_tests PRIVATE llhttp::llhttp)
