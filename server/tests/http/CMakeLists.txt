# fake-client.cpp drives a Connection on fake time; response-parser.cpp reads its responses with
# llhttp; fake-files.cpp is a file source in memory. The fuzz targets share the last two.
target_sources(lancade_tests PRIVATE connection.test.cpp event-stream.test.cpp fake-client.cpp
  fake-files.cpp file-response.test.cpp file-source.test.cpp listener.test.cpp request.test.cpp
  response-parser.cpp response.test.cpp router.test.cpp uri.test.cpp)
target_link_libraries(lancade_tests PRIVATE llhttp::llhttp)
