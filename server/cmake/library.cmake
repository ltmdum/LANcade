# lancade_options and lancade_add_server(), which the build and the source export both include, so
# both compile the library alike.

# Flags for LANcade's own code. Exceptions stay on and RTTI is off on every target, so the
# Linux tests build what the chip runs.
add_library(lancade_options INTERFACE)
target_compile_features(lancade_options INTERFACE cxx_std_20)
# MSVC's /MP compiles a target's files in parallel, which Visual Studio's generator doesn't;
# /utf-8 reads the sources, and writes their strings, as UTF-8 rather than the system's code page.
# GCC's and Clang's go to C++ sources only: an ESP-IDF program's C files link the library too.
target_compile_options(lancade_options INTERFACE
  $<$<CXX_COMPILER_ID:MSVC>:/W4 /permissive- /GR- /MP /utf-8>
  $<$<AND:$<COMPILE_LANGUAGE:CXX>,$<NOT:$<CXX_COMPILER_ID:MSVC>>>:-Wall -Wextra -Wpedantic
    -fno-rtti>)
# windows.h, which Asio's headers include, without its min and max macros or winsock.h.
target_compile_definitions(lancade_options INTERFACE
  $<$<PLATFORM_ID:Windows>:NOMINMAX WIN32_LEAN_AND_MEAN>)

# Defines lancade_server, the library every host program embeds, from the sources after <src> and
# <generated>: the folders its includes start from, its own and the headers CMake writes.
function(lancade_add_server src generated)
  add_library(lancade_server STATIC ${ARGN})
  set_target_properties(lancade_server PROPERTIES CXX_EXTENSIONS OFF)
  target_include_directories(lancade_server PUBLIC ${src} ${generated})
  target_link_libraries(lancade_server PUBLIC lancade_options asio nlohmann_json::nlohmann_json
    PRIVATE llhttp::llhttp utf8proc::utf8proc)
  # Windows' secure random source (BCryptGenRandom), sockets and network interfaces
  # (GetAdaptersAddresses).
  if(WIN32)
    target_link_libraries(lancade_server PRIVATE bcrypt ws2_32 iphlpapi)
  endif()
endfunction()
