# lancade_server (cmake/library.cmake). Each folder of src/ has its own CMakeLists.txt, which adds
# its sources here with target_sources and is added below with add_subdirectory. Includes are from
# src/ (#include "http/router.hpp") and from the generated headers' folder.
lancade_add_server(${CMAKE_CURRENT_SOURCE_DIR} ${PROJECT_BINARY_DIR}/generated create-server.cpp)

# Builds a JSON file into the library as a header: <template>'s @LANCADE_JSON@ becomes the file's
# text, in generated/<header>, which CMake writes again whenever the file changes.
function(lancade_embed_json json template header)
  set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS ${json})
  file(READ ${json} LANCADE_JSON)
  configure_file(${template} ${PROJECT_BINARY_DIR}/generated/${header} @ONLY)
endfunction()

add_subdirectory(alphabetRace)
add_subdirectory(categoryclashshared)
add_subdirectory(doubleBluff)
add_subdirectory(fiveLetterWord)
add_subdirectory(http)
add_subdirectory(lastWordStanding)
add_subdirectory(mindMatch)
add_subdirectory(multicat)
add_subdirectory(ninedash)
add_subdirectory(plugins)
add_subdirectory(quickFire)
add_subdirectory(server)
add_subdirectory(shared)
add_subdirectory(telepathy)
add_subdirectory(tradingExchange)
add_subdirectory(undercoverAgent)
add_subdirectory(undercovershared)
