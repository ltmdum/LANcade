# The libFuzzer targets: fuzz-<name>.cpp builds fuzz_<name>, whose seeds are in
# corpus/fuzz_<name>/. They share support.cpp and two of the Catch2 helpers: the fake file source
# and the response parser. With LANCADE_FUZZ they link libFuzzer; otherwise each is an object
# library built only on request, so it stays in compile_commands.json for clang-tidy. A crash
# becomes a failing Catch2 case first; once fixed, its input joins corpus/fuzz_<name>/.
if(LANCADE_FUZZ)
  set(LANCADE_FUZZ_KIND)
else()
  set(LANCADE_FUZZ_KIND EXCLUDE_FROM_ALL)
endif()

set(HELPERS ${PROJECT_SOURCE_DIR}/tests/http)
add_library(lancade_fuzz_support STATIC ${LANCADE_FUZZ_KIND} support.cpp ${HELPERS}/fake-files.cpp
  ${HELPERS}/response-parser.cpp)
target_include_directories(lancade_fuzz_support PUBLIC ${CMAKE_CURRENT_SOURCE_DIR} ${HELPERS})
target_link_libraries(lancade_fuzz_support PUBLIC lancade_server llhttp::llhttp)

foreach(name connection range conditional path query)
  if(LANCADE_FUZZ)
    add_executable(fuzz_${name} fuzz-${name}.cpp)
    target_link_options(fuzz_${name} PRIVATE -fsanitize=fuzzer)
  else()
    add_library(fuzz_${name} OBJECT EXCLUDE_FROM_ALL fuzz-${name}.cpp)
  endif()
  target_link_libraries(fuzz_${name} PRIVATE lancade_fuzz_support)
endforeach()
