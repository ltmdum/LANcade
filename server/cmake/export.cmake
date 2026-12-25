# lancade_export writes the source export (server/README.md) to <build>/export, replacing what was
# there. The install rules of the `export` component copy its files, so nothing is compiled; only
# that component's install runs them.
set(LANCADE_EXPORT_DIR ${CMAKE_BINARY_DIR}/export)
set(CMAKE_INSTALL_MESSAGE NEVER)

install(FILES cmake/export/CMakeLists.txt DESTINATION . COMPONENT export EXCLUDE_FROM_ALL)
install(FILES cmake/dependencies.cmake cmake/library.cmake DESTINATION cmake
  COMPONENT export EXCLUDE_FROM_ALL)
install(DIRECTORY esp-idf/ DESTINATION esp-idf COMPONENT export EXCLUDE_FROM_ALL)
# server/capi/, the C interface, joins the export here once it exists.
install(DIRECTORY src/ DESTINATION src COMPONENT export EXCLUDE_FROM_ALL
  FILES_MATCHING PATTERN *.cpp PATTERN *.hpp)
install(DIRECTORY ${PROJECT_BINARY_DIR}/generated/ DESTINATION generated
  COMPONENT export EXCLUDE_FROM_ALL)
foreach(name IN LISTS LANCADE_LIBRARY_DEPENDENCIES)
  install(DIRECTORY ${${name}_SOURCE_DIR}/ DESTINATION third-party/${name}
    COMPONENT export EXCLUDE_FROM_ALL)
endforeach()

add_custom_target(lancade_export
  COMMAND ${CMAKE_COMMAND} -E rm -rf ${LANCADE_EXPORT_DIR}
  COMMAND ${CMAKE_COMMAND} --install ${CMAKE_BINARY_DIR} --config $<CONFIG> --component export
    --prefix ${LANCADE_EXPORT_DIR}
  COMMENT "Writing the source export to ${LANCADE_EXPORT_DIR}"
  VERBATIM)
