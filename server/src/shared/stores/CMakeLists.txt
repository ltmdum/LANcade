target_sources(lancade_server PRIVATE categories.cpp category-manager.cpp game-base.cpp
  player-store.cpp)

# data/categories.json becomes the header shared/stores/built-in-categories.hpp, built in as
# LANcade#24 decided.
lancade_embed_json(${PROJECT_SOURCE_DIR}/../data/categories.json built-in-categories.hpp.in
  shared/stores/built-in-categories.hpp)
