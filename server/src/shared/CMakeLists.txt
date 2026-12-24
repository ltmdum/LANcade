# shared/constants.json, the constants the frontend shares, becomes the header
# shared/constants.hpp. Their Doxygen is in constants.hpp.in, as their JSDoc is in shared/src/.
set(LANCADE_CONSTANTS_JSON ${PROJECT_SOURCE_DIR}/../shared/constants.json
  CACHE INTERNAL "The constants the server shares with the frontend")
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS ${LANCADE_CONSTANTS_JSON})
file(READ ${LANCADE_CONSTANTS_JSON} constants)
foreach(name MAX_PLAYER_NAME_LENGTH ANSWER_WITHIN_MS LOCAL_DOCS_PATH)
  string(JSON ${name} GET ${constants} ${name})
endforeach()
configure_file(constants.hpp.in ${PROJECT_BINARY_DIR}/generated/shared/constants.hpp @ONLY)
target_include_directories(lancade_server PUBLIC ${PROJECT_BINARY_DIR}/generated)

target_sources(lancade_server PRIVATE api.cpp countdown.cpp olympics.cpp types.cpp)

add_subdirectory(routes)
add_subdirectory(stores)
add_subdirectory(utils)
