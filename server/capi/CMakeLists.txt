# lancade_capi: the C interface (lancade-server.h) for programs that can't call C++, such as the
# app's Swift and Kotlin. Its header is plain C; behind it, each server runs on a thread of its own.
# It's static, for a program to link. LANCADE_CAPI_SHARED makes it a shared library with the
# server linked in, as CI's android job builds it with the NDK, whose toolchain compiles everything
# position-independent.
option(LANCADE_CAPI_SHARED "Build lancade_capi as a shared library, with the server linked in" OFF)
if(LANCADE_CAPI_SHARED)
  add_library(lancade_capi SHARED lancade-server.cpp)
else()
  add_library(lancade_capi STATIC lancade-server.cpp)
endif()
target_include_directories(lancade_capi PUBLIC ${CMAKE_CURRENT_SOURCE_DIR})
target_link_libraries(lancade_capi PRIVATE lancade_server)
