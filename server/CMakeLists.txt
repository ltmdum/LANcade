cmake_minimum_required(VERSION 3.28)
project(lancade LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

option(LANCADE_SANITIZE "Build everything with ASan and UBSan (GCC and Clang, not on Windows)" OFF)
option(LANCADE_COVERAGE "Instrument LANcade's own code for Clang's source-based coverage" OFF)
option(BUILD_TESTING "Build the Catch2 tests" ON)
option(LANCADE_FUZZ "Build the libFuzzer targets in fuzz/ (Clang only, always with ASan and UBSan)"
  OFF)

find_program(CCACHE_PROGRAM ccache)
if(CCACHE_PROGRAM AND NOT DEFINED CMAKE_CXX_COMPILER_LAUNCHER)
  set(CMAKE_C_COMPILER_LAUNCHER ${CCACHE_PROGRAM})
  set(CMAKE_CXX_COMPILER_LAUNCHER ${CCACHE_PROGRAM})
endif()

# Fuzz runs never write coverage profiles, so they don't count toward the minimums.
if(LANCADE_FUZZ)
  if(NOT CMAKE_CXX_COMPILER_ID MATCHES "Clang" OR LANCADE_COVERAGE)
    message(FATAL_ERROR "LANCADE_FUZZ needs Clang, for libFuzzer, and LANCADE_COVERAGE off")
  endif()
  set(LANCADE_SANITIZE ON)
  # Everything reports its edges to libFuzzer; only the targets link libFuzzer's main.
  add_compile_options(-fsanitize=fuzzer-no-link)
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
# MSVC's /MP compiles a target's files in parallel, which Visual Studio's generator doesn't;
# /utf-8 reads the sources, and writes their strings, as UTF-8 rather than the system's code page.
target_compile_options(lancade_options INTERFACE
  $<$<CXX_COMPILER_ID:MSVC>:/W4 /permissive- /GR- /MP /utf-8>
  $<$<NOT:$<CXX_COMPILER_ID:MSVC>>:-Wall -Wextra -Wpedantic -fno-rtti>)
# windows.h, which Asio's headers include, without its min and max macros or winsock.h.
target_compile_definitions(lancade_options INTERFACE
  $<$<PLATFORM_ID:Windows>:NOMINMAX WIN32_LEAN_AND_MEAN>)

# Each instrumented process writes its own profile, profiles/<pid>.profraw in the build folder,
# which scripts/check-cpp-coverage.js merges.
if(LANCADE_COVERAGE)
  set(LANCADE_PROFILE -fprofile-instr-generate=${CMAKE_BINARY_DIR}/profiles/%p.profraw)
  target_compile_options(lancade_options INTERFACE ${LANCADE_PROFILE} -fcoverage-mapping)
  target_link_options(lancade_options INTERFACE ${LANCADE_PROFILE})
endif()

add_subdirectory(src)
add_subdirectory(desktop)
add_subdirectory(test-host)

if(BUILD_TESTING)
  enable_testing()
  add_subdirectory(tests)
endif()

# Without LANCADE_FUZZ the targets are only compiled on request, so clang-tidy reads them.
if(LANCADE_FUZZ OR BUILD_TESTING)
  add_subdirectory(fuzz)
endif()
