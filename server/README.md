# LANcade's C++ server

`lancade_server` (`src/`), the library every host program embeds, with its C interface for programs that can't call C++ (`capi/`), the desktop program (`desktop/`), the test host (`test-host/`), the chip build (`chip/`), the Catch2 tests (`tests/`) and the fuzz targets (`fuzz/`).

## Source export

The app and the firmware compile the library from a source export, so every host builds the same code. `npm run export -w server` writes it to `server/build/release/export/`, replacing what was there. It compiles nothing. The export holds:

- `CMakeLists.txt`: builds `lancade_server` and `lancade_capi` with no download
- `cmake/`: the pins and the library's flags, as `server/` uses them
- `esp-idf/lancade_server/`: the ESP-IDF component that builds the library for the chip
- `src/`: the library's sources and headers
- `capi/`: the C interface
- `generated/`: the headers CMake writes from the repo's JSON files
- `third-party/<name>/`: what each pinned library builds from, and its licence, which FetchContent uses in place

Copy the folder anywhere, then build it with CMake 3.28 or newer (`cmake -S export -B build && cmake --build build`), add it to a project with `add_subdirectory` and link `lancade_server` or `lancade_capi`, or add its `esp-idf/` to an ESP-IDF project's `EXTRA_COMPONENT_DIRS` and require `lancade_server` (with `CONFIG_COMPILER_CXX_EXCEPTIONS` and `CONFIG_LWIP_IPV6`). CI's `cpp` job builds it with no network, `chip` builds `chip/`, a bare ESP-IDF project, with it for the ESP32-S3, and `android` and `ios` build it for the app's targets.
