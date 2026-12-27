# lancade_capi: the C interface (lancade-server.h) for programs that can't call C++, such as the
# app's Swift and Kotlin. Its header is plain C; behind it, each server runs on a thread of its own.
add_library(lancade_capi STATIC lancade-server.cpp)
target_include_directories(lancade_capi PUBLIC ${CMAKE_CURRENT_SOURCE_DIR})
target_link_libraries(lancade_capi PRIVATE lancade_server)
