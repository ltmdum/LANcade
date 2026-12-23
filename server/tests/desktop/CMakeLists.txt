target_sources(lancade_tests PRIVATE host-program.test.cpp root-folder.test.cpp)
target_link_libraries(lancade_tests PRIVATE lancade_host_program)
# The desktop program, which a test runs.
add_dependencies(lancade_tests lancade-server)
target_compile_definitions(lancade_tests PRIVATE
  LANCADE_DESKTOP_PROGRAM="$<TARGET_FILE:lancade-server>")
