# lancade_server: the library every host program embeds. Each folder of src/ has its own
# CMakeLists.txt, which adds its sources here with target_sources and is added below with
# add_subdirectory. Includes are from src/: #include "http/router.hpp". The library is an
# INTERFACE target until its first source lands; that change makes it STATIC and these links
# PUBLIC or PRIVATE.
add_library(lancade_server INTERFACE)
target_include_directories(lancade_server INTERFACE ${CMAKE_CURRENT_SOURCE_DIR})
target_link_libraries(lancade_server INTERFACE lancade_options asio llhttp::llhttp
  nlohmann_json::nlohmann_json)
