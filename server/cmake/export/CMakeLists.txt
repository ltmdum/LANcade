# LANcade's server library and its C interface, exported by its server/cmake/export.cmake with
# everything they build from. Builds lancade_server and lancade_capi with no download, on its own
# or added to another project with add_subdirectory.
cmake_minimum_required(VERSION 3.28)
project(lancade_server LANGUAGES C CXX)

# FetchContent uses the copies in third-party/, and fails rather than download anything else.
set(LANCADE_THIRD_PARTY_DIR ${CMAKE_CURRENT_SOURCE_DIR}/third-party)
set(FETCHCONTENT_FULLY_DISCONNECTED ON)
include(cmake/dependencies.cmake)
include(cmake/library.cmake)

# src/ holds the library's sources and nothing else.
file(GLOB_RECURSE sources CONFIGURE_DEPENDS src/*.cpp)
lancade_add_server(${CMAKE_CURRENT_SOURCE_DIR}/src ${CMAKE_CURRENT_SOURCE_DIR}/generated ${sources})
add_subdirectory(capi)
