target_sources(lancade_server PRIVATE categories.cpp category-manager.cpp game-base.cpp
  player-store.cpp)

# data/categories.json becomes the header shared/stores/built-in-categories.hpp, built in as
# LANcade#24 decided.
set(LANCADE_CATEGORIES_JSON ${PROJECT_SOURCE_DIR}/../data/categories.json)
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS ${LANCADE_CATEGORIES_JSON})
file(READ ${LANCADE_CATEGORIES_JSON} LANCADE_CATEGORIES)
configure_file(built-in-categories.hpp.in
  ${PROJECT_BINARY_DIR}/generated/shared/stores/built-in-categories.hpp @ONLY)
