target_sources(lancade_server PRIVATE catalogue.cpp config.cpp demo-video.cpp empty-session-reset.cpp
  game-master-role.cpp games.cpp heartbeat-route.cpp
  lifecycle.cpp line-icon.cpp medal-recorder.cpp player-colours.cpp presence.cpp registry.cpp
  round-routes.cpp takeover-routes.cpp types.cpp waiting-players.cpp)

# The repo's games.config.json is built into the library, as the config a server uses when
# GAMES_CONFIG_PATH names no file (LANcade#23): Node finds the file from its own source folder,
# but a C++ program can be built, downloaded or flashed anywhere; the app always passes a path;
# and so an edited games.config.json takes effect here only after a rebuild.
lancade_embed_json(${PROJECT_SOURCE_DIR}/../games.config.json games-config.hpp.in
  plugins/games-config.hpp)
