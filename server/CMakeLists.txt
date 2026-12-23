cmake_minimum_required(VERSION 3.28)
project(lancade LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

option(LANCADE_SANITIZE "Build everything with ASan and UBSan (GCC and Clang, not on Windows)" OFF)
option(BUILD_TESTING "Build the Catch2 tests" ON)

find_program(CCACHE_PROGRAM ccache)
if(CCACHE_PROGRAM AND NOT DEFINED CMAKE_CXX_COMPILER_LAUNCHER)
  set(CMAKE_C_COMPILER_LAUNCHER ${CCACHE_PROGRAM})
  set(CMAKE_CXX_COMPILER_LAUNCHER ${CCACHE_PROGRAM})
endif()

# Before the dependencies, so the libraries are instrumented too.
if(LANCADE_SANITIZE AND NOT WIN32)
  add_compile_options(-fsanitize=address,undefined -fno-sanitize-recover=all
    -fno-omit-frame-pointer)
  add_link_options(-fsanitize=address,undefined)
endif()

include(cmake/dependencies.cmake)

# Flags for LANcade's own code. Exceptions stay on and RTTI is off on every target, so the
# Linux tests build what the chip runs.
add_library(lancade_options INTERFACE)
target_compile_options(lancade_options INTERFACE
  $<$<CXX_COMPILER_ID:MSVC>:/W4 /permissive- /GR->
  $<$<NOT:$<CXX_COMPILER_ID:MSVC>>:-Wall -Wextra -Wpedantic -fno-rtti>)

add_subdirectory(src)
add_subdirectory(desktop)
add_subdirectory(test-host)

if(BUILD_TESTING)
  enable_testing()
  add_subdirectory(tests)
endif()
