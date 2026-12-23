# lancade-server: the desktop program. lancade_host is what it shares with lancade-test-server:
# settings from the environment and the root folder, the console, and stopping on a signal.
add_library(lancade_host STATIC host.cpp root-folder.cpp)
target_include_directories(lancade_host PUBLIC ${PROJECT_SOURCE_DIR})
target_link_libraries(lancade_host PUBLIC lancade_server)

add_executable(lancade-server main.cpp)
target_link_libraries(lancade-server PRIVATE lancade_host)
