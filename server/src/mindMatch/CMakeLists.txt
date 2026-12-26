target_sources(lancade_server PRIVATE mindmatch.cpp plugin.cpp)

# backend/src/mindMatch/prompts.json becomes the header mindMatch/prompts.hpp, built in: an array
# with each prompt's word its own string literal, as MSVC refuses a literal over 16 KB and the
# file is over 100 KB. Each prompt is a flat object, so a regular expression finds them all at
# once, where string(JSON) on the whole file for each would take seconds; the count checks it.
set(prompts_json ${PROJECT_SOURCE_DIR}/../backend/src/mindMatch/prompts.json)
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS ${prompts_json})
file(READ ${prompts_json} json)
string(JSON LANCADE_PROMPT_COUNT LENGTH "${json}")
string(REGEX MATCHALL "{[^}]*}" prompts "${json}")
list(LENGTH prompts found)
if(NOT found EQUAL LANCADE_PROMPT_COUNT)
  message(FATAL_ERROR "${prompts_json}: found ${found} of its ${LANCADE_PROMPT_COUNT} prompts")
endif()
set(LANCADE_PROMPTS "")
foreach(prompt IN LISTS prompts)
  string(JSON id GET "${prompt}" id)
  string(JSON text GET "${prompt}" text)
  string(JSON blank GET "${prompt}" blankPosition)
  string(APPEND LANCADE_PROMPTS "    {${id}, R\"(${text})\", MindMatchBlank::${blank}},\n")
endforeach()
configure_file(prompts.hpp.in ${PROJECT_BINARY_DIR}/generated/mindMatch/prompts.hpp @ONLY)
