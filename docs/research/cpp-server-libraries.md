# C++ libraries for the server: HTTP, event stream, JSON, tests and builds

Research for the ticket [C++ libraries for HTTP, event stream, JSON, tests and builds on every target](https://github.com/ltmdum/LANcade/issues/17). Sources were read on 2026-12-18. Nothing was installed or measured.

## Answer

| Job | Pick | Runner-up |
|---|---|---|
| HTTP/1.1 server, event stream, timers, static files | **Boost.Beast on Boost.Asio**, with one thread running the `io_context` | cpp-httplib (app and Linux only: it can't target the chip) |
| JSON | **Boost.JSON** | nlohmann/json, used as `ordered_json` |
| Unit tests | **Catch2 v3** | GoogleTest |
| Build and dependencies | **CMake with FetchContent**, pinned archive URLs and hashes | CPM.cmake |

- **The standard library has no networking.** The Networking TS (ISO/IEC TS 19216:2018), which is based on Asio, was published but never merged into the standard ([cppreference](https://en.cppreference.com/w/cpp/experimental.html)). So sockets, timers and the event loop come from Asio, and Beast is the only Asio-based HTTP candidate that can hold a response open (Crow can't, see below).
- **One `io_context` thread works like Node.** Express runs every route, timer and event-stream write on one thread. Asio calls completion handlers only on threads that are running `io_context::run()` ([Asio: threads](https://think-async.com/Asio/asio-1.38.2/doc/asio/overview/core/threads.html)), so `steady_timer` can replace `setInterval` and the game state needs no locks. With cpp-httplib or CivetWeb, each open event stream holds a thread of its own.
- **Boost.JSON comes in the same download as Beast.** It keeps object keys in insertion order, as `JSON.stringify` does. Its documentation covers `-fno-exceptions` and use on embedded devices.
- **Excluded:** Mongoose, whose GPLv2 licence can't ship inside the closed app (see `NOTICE.md`), and Crow, which has no event-stream support.
- **Biggest risk:** no one, Espressif included, packages Beast for ESP-IDF. Espressif's `esp-boost` ports Boost 1.87 with Asio and JSON marked "not fully validated", and doesn't include Beast at all. The first chip task should be a Beast event-stream server on the dev board. [Risks and fallbacks](#risks-and-fallbacks) lists the fallbacks.

## What the server needs

- HTTP/1.1 with keep-alive, about 25 JSON routes and no TLS.
- One `text/event-stream` response per client (about 10), held open with a 30 s heartbeat (`backend/src/server.ts`), plus a 1 s server tick.
- Static files: the frontend and about 9 MB of MP4s. Byte ranges are required: "HTTP servers hosting media files for iOS must support byte-range requests, which iOS uses to perform random access in media playback" ([Apple, Safari Web Content Guide](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariWebContent/CreatingVideoforSafarioniPhone/CreatingVideoforSafarioniPhone.html)). Express's `express.static` handles ranges today.
- The LAN-only checks and rate limiter are LANcade's own code (`shared/utils/rate-limiter.ts`), so no library is needed for them.

## Licences

All the picks are compatible with MIT:

- **BSL-1.0 (Boost, Asio, Catch2):** copies "solely in the form of machine-executable object code" need no notice ([licence text](https://www.boost.org/LICENSE_1_0.txt)).
- **MIT (cpp-httplib, glaze, nlohmann/json, doctest, CivetWeb) and BSD-3-Clause (Crow, GoogleTest):** ship the notice with the binary, for example in the app's licence list. BSD-3-Clause says so explicitly.
- **Apache-2.0 (ESP-IDF, `esp-boost`'s own files):** compatible with MIT. It applies only to the chip's firmware.
- **GPLv2 or commercial (Mongoose):** not compatible ([LICENSE](https://github.com/cesanta/mongoose/blob/master/LICENSE)).

## HTTP and event stream

| Candidate | Licence | Maintenance | Threads | Exceptions | Event stream | Static files and ranges |
|---|---|---|---|---|---|---|
| **Boost.Asio + Boost.Beast** | BSL-1.0 | Boost 1.93.0 was tagged on 2026-12-09, after 1.91 (Apr) and 1.92 (Aug) ([tags](https://github.com/boostorg/boost/tags)). Beast's last commits were in Nov 2026. | Asynchronous on any number of threads, one included. Asio adds one internal thread only for asynchronous name resolution ([Asio: implementation notes](https://think-async.com/Asio/asio-1.38.2/doc/asio/overview/implementation.html)), which a server doesn't use. | Asio works without them through `ASIO_NO_EXCEPTIONS` and a user-supplied `throw_exception` ([source](https://github.com/chriskohlhoff/asio/blob/asio-1-39-0/include/asio/detail/throw_exception.hpp)). Beast has had only "partial support for `BOOST_NO_EXCEPTIONS`" since Boost 1.69 ([release notes](https://github.com/boostorg/beast/blob/develop/doc/qbk/release_notes.qbk)), so plan on exceptions. | Yes: send the header, then the body in pieces (`buffer_body`, shown in the ["Send Child Process Output" example](https://www.boost.org/doc/libs/latest/libs/beast/doc/html/beast/more_examples/send_child_process_output.html)). | `file_body` sends a whole file. Beast has no range, MIME or directory handling, and its examples send whole files, so LANcade writes that part itself. |
| Standalone Asio (an event loop, not an HTTP server) | BSL-1.0 | 1.38.2 stable (2026-07-18), 1.39.0 development (2026-11-06) ([README](https://github.com/chriskohlhoff/asio/blob/asio-1-39-0/README)). Espressif's component is at 1.32.0. | As above | As above | Needs its own HTTP layer. Beast can't use it, because Beast requires Boost.Asio ([Beast README](https://github.com/boostorg/beast#requirements)). | No |
| cpp-httplib | MIT | v0.72.0 came out on 2026-12-18, the fourth release in three weeks. It has one maintainer and is still on 0.x. | Blocking I/O with a thread pool of at least `max(8, cores−1)` threads, which grows to four times that under load ([README](https://github.com/yhirose/cpp-httplib/blob/v0.72.0/README.md#default-thread-pool-support)). | Optional: `CPPHTTPLIB_NO_EXCEPTIONS`, tested in CI | Yes, with `set_chunked_content_provider`. The [SSE example](https://github.com/yhirose/cpp-httplib/blob/v0.72.0/example/ssesvr.cc) parks each stream's worker thread on a condition variable. | Yes: `set_mount_point`, plus 206, multipart and 416 range responses built in |
| Mongoose | GPLv2 or commercial | 7.24 (2026-11-18) | A single-threaded event manager | C | Yes | Yes |
| CivetWeb | MIT | The last release, v1.16, came out on 2023-04-10. The last commit on master was on 2026-04-19. | One thread per connection (`num_threads`, default 50) ([user manual](https://github.com/civetweb/civetweb/blob/master/docs/UserManual.md)). Its docs say 16 kB of stack per thread "could be sufficient" ([Embedding.md](https://github.com/civetweb/civetweb/blob/master/docs/Embedding.md)). | C | Yes, with `mg_send_chunk`, but a stream holds its thread | Yes, ranges included (`Content-Range` in `civetweb.c`) |
| Crow | BSD-3-Clause | v1.3.5 (2026-10-03) | Asio-based, on one thread or several | Uses them | **No.** The maintainer wrote in 2025 that "Server Sent events are not implemented" ([#1027](https://github.com/CrowCpp/Crow/issues/1027)), and chunked streaming is still open ([#1013](https://github.com/CrowCpp/Crow/issues/1013)). | Serves a static directory (ranges not checked) |

### Does each one build and run on each target?

| Candidate | Linux x86_64 | iOS (device and simulator) | Android NDK (arm64-v8a, x86_64) | ESP-IDF (FreeRTOS, lwIP) |
|---|---|---|---|---|
| Boost.Asio + Beast | Yes. Asio is regularly tested on Linux, macOS, FreeBSD and Windows ([Asio: using](https://think-async.com/Asio/asio-1.36.0/doc/asio/using.html)). | Listed as "may also work" (same page) | Listed as "may also work" | **Unproven.** [`esp-boost`](https://github.com/espressif/esp-boost) 0.6.0 ports Boost 1.87 and needs ESP-IDF 5.5 or later. It marks Asio and JSON as "ported, but has not been fully validated with tests". It doesn't include Beast, or three of the libraries Beast depends on: `logic`, `static_string` and `type_index` ([Beast's CMakeLists](https://github.com/boostorg/beast/blob/boost-1.93.0/CMakeLists.txt)). No public report of Beast running on ESP-IDF was found. |
| Standalone Asio | Yes | Listed as "may also work" | Listed as "may also work" | Yes: Espressif maintains the [`espressif/asio` component](https://github.com/espressif/esp-protocols/tree/master/components/asio). It patches `posix_event`, sets `ASIO_NO_EXCEPTIONS` when exceptions are off and `ASIO_NO_TYPEID` when RTTI is off, and needs IPv6 enabled in lwIP. |
| cpp-httplib | Yes | POSIX, but the README doesn't list it | POSIX, but the README doesn't list it | **No:** "32-bit platforms are NOT supported", and the ESP32 chips are 32-bit ([README](https://github.com/yhirose/cpp-httplib/blob/v0.72.0/README.md)) |
| CivetWeb | Yes | Listed in its README | Listed in its README | Not listed |
| Mongoose | Yes | Not listed | Listed in its README | Yes, through lwIP. It is excluded by its licence. |

## JSON

| Candidate | Licence | Maintenance | Standard | Exceptions | Key order | Targets |
|---|---|---|---|---|---|---|
| **Boost.JSON** | BSL-1.0 | Ships with each Boost release. The last commits were in Dec 2026. | C++11 | "Supports `-fno-exceptions`, detected automatically", with a user-supplied `boost::throw_exception`. ([docs](https://www.boost.org/doc/libs/latest/libs/json/doc/html/index.html)). `parse` has overloads that report through an `error_code` ([`parse.hpp`](https://github.com/boostorg/json/blob/boost-1.93.0/include/boost/json/parse.hpp)). | Insertion order: objects are a contiguous sequence container ([`object.hpp`](https://github.com/boostorg/json/blob/boost-1.93.0/include/boost/json/object.hpp)) | Platform-independent. The docs say it "works great on embedded devices", with 256-byte stack buffers on non-Intel CPUs. It can be header-only through `src.hpp`. `esp-boost` includes it, marked not fully validated. |
| glaze | MIT | v9.1.0 came out on 2026-10-28. Major versions change often: v8.3 (Aug), v9.0 (Sep 2026). | **C++23.** CI uses Clang 19+, GCC 13+ and the latest Apple Clang ([README](https://github.com/stephenberry/glaze/blob/main/README.md#compilersystem-support)). | None used: it compiles with `-fno-exceptions` | Struct declaration order, through reflection | It is "tested for both 64bit and 32bit". **The app's React Native 0.81.5 pins NDK 27.1, which is clang 18.0.1, below glaze's tested Clang 19** (NDK r28 is clang 19.0.0, see [Android](#android)). ESP-IDF 6.1.1 ships GCC 15.2, but ESP-IDF isn't in glaze's CI. |
| nlohmann/json | MIT | v3.12.0 came out on 2025-04-11, with no release since. The `develop` branch had commits in Dec 2026. | C++11. Known to work with GCC 4.8–16.2, Clang 3.4–22.1 and Apple Clang 15–21 ([README](https://github.com/nlohmann/json#supported-compilers)). | `JSON_NOEXCEPTION` turns every `throw` into `std::abort()` ([docs](https://json.nlohmann.me/api/macros/json_noexception/)), so without exceptions a malformed request body ends the process unless every parse and access checks first. | Sorted by default (`std::map`). `ordered_json` keeps insertion order ([README](https://github.com/nlohmann/json#order-of-object-keys)). | All |

## Unit tests

The tests run in CI on Linux, not inside the app or firmware, so the licence and size only matter for the build.

| Candidate | Licence | Maintenance | Standard | Without exceptions | Notes |
|---|---|---|---|---|---|
| **Catch2 v3** | BSL-1.0 | v3.16.1 came out on 2026-10-08. Releases are about monthly. | C++14 (`cxx_std_14`) | `CATCH_CONFIG_DISABLE_EXCEPTIONS`: a failed `REQUIRE` then terminates ([configuration](https://github.com/catchorg/Catch2/blob/devel/docs/configuration.md)) | A compiled library since v3. Its docs show FetchContent use and CTest registration ([cmake-integration](https://github.com/catchorg/Catch2/blob/devel/docs/cmake-integration.md)). `SECTION`s nest like vitest's `describe`/`it`. |
| GoogleTest | BSD-3-Clause | v1.18.0 came out on 2026-08-10. | C++17 | `GTEST_HAS_EXCEPTIONS=0` ([gtest-port.h](https://github.com/google/googletest/blob/main/googletest/include/gtest/internal/gtest-port.h)) | Includes gMock. It is thread-safe where pthreads exist, and it is the most widely used of the four (39.9k stars). |
| doctest | MIT | v2.5.3 came out on 2026-07-06, after a gap from v2.4.11 (2023-03) to v2.4.12 (2025-04). | C++11 | `DOCTEST_CONFIG_NO_EXCEPTIONS` | A single header with the fastest compile times ([README](https://github.com/doctest/doctest)) |
| Boost.Test | BSL-1.0 | Ships with Boost. The last commits were in Oct 2026. | Not checked | Not checked | It adds nothing to download once Boost is fetched, but has the smallest community (217 stars, against 21.6k for Catch2 and 7k for doctest). |

## Build and dependencies

| Option | Licence | Maintenance | What someone who clones the repo needs | Targets |
|---|---|---|---|---|
| **CMake + FetchContent** | BSD-3 (CMake) | Docs for CMake 4.5.1 | Nothing beyond CMake. FetchContent was added in CMake 3.11 and `FetchContent_MakeAvailable` in 3.14. `FIND_PACKAGE_ARGS` (3.24) can use an installed Boost first ([docs](https://cmake.org/cmake/help/latest/module/FetchContent.html)). | Android: the NDK's toolchain file, applied automatically by Gradle's `externalNativeBuild` ([NDK: CMake](https://developer.android.com/ndk/guides/cmake)). iOS: the Xcode generator, with the simulator picked by `-sdk iphonesimulator` ([cmake-toolchains](https://cmake.org/cmake/help/latest/manual/cmake-toolchains.7.html)). ESP-IDF builds with CMake 3.22 or later and documents adding third-party CMake projects to components, but its guide doesn't mention FetchContent ([build system](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-guides/build-system.html)). |
| CPM.cmake | MIT | v0.43.2 (2026-09-24) | One script, committed to the repo or downloaded at configure time. It wraps FetchContent and adds `CPM_SOURCE_CACHE`, which shares downloads between build directories ([README](https://github.com/cpm-cmake/CPM.cmake)). | Same as FetchContent |
| vcpkg | MIT | Daily commits. It has ports for every candidate (asio 1.38.2, boost-beast 1.92.0, …). | A vcpkg clone and its bootstrap | `arm64-android` and `x64-android` are built-in triplets. The iOS triplets are community triplets, which are "not tested by the curated registry's continuous integration" ([triplets](https://learn.microsoft.com/en-us/vcpkg/concepts/triplets)). There's no ESP-IDF or Xtensa triplet. |
| Conan | MIT | 2.35.0 (2026-11-30) | Python 3.8 or later and `pip install conan`, or a standalone installer ([install](https://docs.conan.io/2/installation.html)) | Profiles per target. No ESP-IDF support was found. |

- **Boost's size is the cost of FetchContent.** The `boost-1.93.0-cmake.tar.xz` release archive is 119.6 MB ([release assets](https://github.com/boostorg/boost/releases/tag/boost-1.93.0)). `BOOST_INCLUDE_LIBRARIES=beast;json` limits what's configured and built, but not what's downloaded ([boostorg/cmake](https://github.com/boostorg/cmake#using-boost-with-fetchcontent)). The other way is to fetch the individual `boostorg/<lib>` repositories with all their dependencies (same page). Five target builds (Linux, two Android ABIs, iOS device and simulator) each download the archive again, unless a shared `SOURCE_DIR` or CPM's cache is used.
- **The chip uses ESP-IDF's own fetcher:** the IDF Component Manager (`idf_component.yml`) pulls `espressif/asio` and `espressif/esp-boost`.
- **The app's iOS build** goes through a CocoaPods podspec, not CMake. Header-only libraries (Asio, Beast, Boost.JSON through `src.hpp`) are the easiest to include there. This belongs to the ticket "The app's native module: JS interface and build".

## Target notes

### ESP-IDF

- C++ exceptions are off by default, and turning them on "normally increases application binary size by a few KB".
- RTTI is also off by default, and turning it on "typically increases the binary size by tens of kB".
- `<iostream>` adds "about 200 kB".
- C++ threads are pthreads on top of FreeRTOS tasks ([ESP-IDF C++ support, v6.1.1](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-guides/cplusplus.html)).
- The default standard is `gnu++23` in v5.5 ([v5.5.1](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-guides/cplusplus.html)) and `gnu++26` in v6.1.1. v6.1.1 ships GCC 15.2.0 (`tools/tools.json`).
- `esp-boost` asks for both exceptions and RTTI.
- lwIP allows 10 sockets by default (`LWIP_MAX_SOCKETS`, range 1–253, [Kconfig](https://github.com/espressif/esp-idf/blob/v6.1.1/components/lwip/Kconfig)). Ten event streams, video downloads and the listening socket need more.
- ESP-IDF's own `esp_http_server` (Apache-2.0) supports chunked responses and asynchronous handlers for "multiple long-running simultaneous requests" ([docs](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/protocols/esp_http_server.html)). It runs only on the chip.

### Android

- The app's React Native 0.81.5 pins NDK `27.1.12297006`.
- NDK r27 is clang-r522817 (18.0.1), and NDK r28 is clang-r530567 (19.0.0) (`AndroidVersion.txt` in [Android's clang prebuilts](https://android.googlesource.com/platform/prebuilts/clang/host/linux-x86/)).
- From r28, 16 KB page alignment is the default ([Changelog r28](https://github.com/android/ndk/wiki/Changelog-r28)). On r27 it has to be turned on with a flag.

### iOS

Asio lists iOS as "may also work". No iOS-specific blocker was found for any candidate.

## Binary size

- **Published:**
  - glaze: the default mode carries about 278 KB of lookup tables, and `opts_size` cuts the integer tables to about 400 B. `glaze_DEFAULT_OPTIMIZATION_SIZE` makes the small tables the default for the whole build ([README](https://github.com/stephenberry/glaze/blob/main/README.md), [optimization levels](https://github.com/stephenberry/glaze/blob/main/docs/optimization-levels.md)).
  - ESP-IDF: the costs of exceptions, RTTI and `<iostream>`, quoted above.
- **Not published:** Asio, Beast, Boost.JSON, cpp-httplib, CivetWeb, Crow and nlohmann/json. The templated libraries only add the code that's used.
- **Next step:** measure the sizes in the chip task.

## Risks and fallbacks

1. **Beast on ESP-IDF is unproven.** The first chip task should build a Beast server with one event stream and one range request on the dev board, on top of `esp-boost` plus Beast and its three missing dependencies. If that fails, there are two fallbacks:
   - **Standalone Asio plus [llhttp](https://github.com/nodejs/llhttp)**, on every target. llhttp is Node's own HTTP parser: MIT, with v9.5.0 out on 2026-12-03. Espressif maintains this Asio, and llhttp parses requests exactly as Node does, but LANcade would write its own response, event-stream and file code.
   - **`esp_http_server` on the chip only**, behind the seam from the ticket "Server core: library interface, event loop and how hosts embed it". That adds a second HTTP layer.
2. **The Boost download is about 120 MB.** It is fetched automatically but is slow on a first clone. A shared source directory or CPM's cache keeps it to one download per machine.
3. **If the beacon ends up a 64-bit Linux board** (the ticket "Which hardware class the C++ server targets, and whether to go ahead"), cpp-httplib can serve every target. It still needs a thread for each open stream.
