# lancade_server: the library every host program embeds. Each folder of src/ has its own
# CMakeLists.txt, which adds its sources here with target_sources and is added below with
# add_subdirectory. Includes are from src/: #include "http/router.hpp".
add_library(lancade_server STATIC create-server.cpp)
target_include_directories(lancade_server PUBLIC ${CMAKE_CURRENT_SOURCE_DIR})
target_link_libraries(lancade_server PUBLIC lancade_options asio nlohmann_json::nlohmann_json
  PRIVATE llhttp::llhttp utf8proc::utf8proc)

# Builds a JSON file into the library as a header: <template>'s @LANCADE_JSON@ becomes the file's
# text, in generated/<header>, which CMake writes again whenever the file changes.
function(lancade_embed_json json template header)
  set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS ${json})
  file(READ ${json} LANCADE_JSON)
  configure_file(${template} ${PROJECT_BINARY_DIR}/generated/${header} @ONLY)
endfunction()

add_subdirectory(categoryclashshared)
add_subdirectory(http)
add_subdirectory(plugins)
add_subdirectory(quickFire)
add_subdirectory(server)
add_subdirectory(shared)
add_subdirectory(telepathy)

# Windows' secure random source (BCryptGenRandom), sockets and network interfaces
# (GetAdaptersAddresses).
if(WIN32)
  target_link_libraries(lancade_server PRIVATE bcrypt ws2_32 iphlpapi)
endif()
