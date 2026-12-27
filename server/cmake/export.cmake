# lancade_export writes the source export (server/README.md) to <build>/export, replacing what was
# there. The install rules of the `export` component copy its files, so nothing is compiled; only
# that component's install runs them.
set(LANCADE_EXPORT_DIR ${CMAKE_BINARY_DIR}/export)
set(CMAKE_INSTALL_MESSAGE NEVER)

install(FILES cmake/export/CMakeLists.txt DESTINATION . COMPONENT export EXCLUDE_FROM_ALL)
install(FILES cmake/dependencies.cmake cmake/library.cmake DESTINATION cmake
  COMPONENT export EXCLUDE_FROM_ALL)
install(DIRECTORY esp-idf/ DESTINATION esp-idf COMPONENT export EXCLUDE_FROM_ALL)
install(DIRECTORY src/ DESTINATION src COMPONENT export EXCLUDE_FROM_ALL
  FILES_MATCHING PATTERN *.cpp PATTERN *.hpp)
install(DIRECTORY capi/ DESTINATION capi COMPONENT export EXCLUDE_FROM_ALL)
install(DIRECTORY ${PROJECT_BINARY_DIR}/generated/ DESTINATION generated
  COMPONENT export EXCLUDE_FROM_ALL)

# What of each pin's archive the build reads, and its licence: the rest (tests, examples, docs)
# is most of the archives. A file a new pin's build reads fails the export's offline build in CI
# until it's listed here.
set(asio_export asio/include asio/COPYING asio/LICENSE_1_0.txt)
set(llhttp_export CMakeLists.txt cmake include src libllhttp.pc.in LICENSE LICENSE-MIT)
set(nlohmann_json_export CMakeLists.txt cmake include nlohmann_json.natvis LICENSE.MIT)
set(utf8proc_export CMakeLists.txt utils.cmake utf8proc.c utf8proc.h utf8proc_data.c LICENSE.md)
foreach(name IN LISTS LANCADE_LIBRARY_DEPENDENCIES)
  foreach(path IN LISTS ${name}_export)
    cmake_path(GET path PARENT_PATH parent)
    if(IS_DIRECTORY ${${name}_SOURCE_DIR}/${path})
      set(kind DIRECTORY)
    else()
      set(kind FILES)
    endif()
    install(${kind} ${${name}_SOURCE_DIR}/${path} DESTINATION third-party/${name}/${parent}
      COMPONENT export EXCLUDE_FROM_ALL)
  endforeach()
endforeach()

add_custom_target(lancade_export
  COMMAND ${CMAKE_COMMAND} -E rm -rf ${LANCADE_EXPORT_DIR}
  COMMAND ${CMAKE_COMMAND} --install ${CMAKE_BINARY_DIR} --config $<CONFIG> --component export
    --prefix ${LANCADE_EXPORT_DIR}
  COMMENT "Writing the source export to ${LANCADE_EXPORT_DIR}"
  VERBATIM)
