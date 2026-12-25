# LANcade's C++ server

`lancade_server` (`src/`), the library every host program embeds, with the desktop program (`desktop/`), the test host (`test-host/`), the Catch2 tests (`tests/`) and the fuzz targets (`fuzz/`).

## Source export

The app and the firmware compile the library from a source export, so every host builds the same code. `npm run export -w server` writes it to `server/build/release/export/`, replacing what was there. It compiles nothing. The export holds:

- `CMakeLists.txt`: builds `lancade_server` with no download
- `cmake/`: the pins and the library's flags, as `server/` uses them
- `src/`: the library's sources and headers
- `generated/`: the headers CMake writes from the repo's JSON files
- `third-party/<name>/`: each pinned library's sources, which FetchContent uses in place

Copy the folder anywhere, then build it with CMake 3.28 or newer (`cmake -S export -B build && cmake --build build`), or add it to a project with `add_subdirectory` and link `lancade_server`. CI's `cpp` job builds it with no network.
