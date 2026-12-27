target_sources(lancade_tests PRIVATE lancade-server.test.cpp plain-c.c)
target_link_libraries(lancade_tests PRIVATE lancade_capi)
# plain-c.c includes the C interface's header as C11, so anything in it that isn't C fails the
# build.
set_target_properties(lancade_tests PROPERTIES C_STANDARD 11 C_STANDARD_REQUIRED ON
  C_EXTENSIONS OFF)
set_source_files_properties(plain-c.c PROPERTIES COMPILE_OPTIONS "-Wall;-Wextra;-pedantic-errors")
