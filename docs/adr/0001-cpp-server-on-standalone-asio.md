# The C++ server runs on standalone Asio with its own HTTP layer

The server moves from Express to C++ so that a beacon can be a microcontroller and the app can drop `nodejs-mobile`. One server library runs on Linux x86_64, Android, iOS and the beacon's ESP32-S3. Boost has no validated port to the chip's ESP-IDF, so the server uses standalone Asio, which Espressif maintains, with llhttp (Node's own request parser) and an HTTP layer of our own on top. That layer is the one deliberate exception to preferring a trusted library over our own code: no HTTP library on standalone Asio has been shown to run on the chip.

## Decisions

- **Beacon chip:** ESP32-S3-WROOM-1-N16R8 (8 MB PSRAM, 16 MB flash), with the assets in flash and no SD card. A beacon serves at most 15 phones, the Game Master's included. If the chip fails the 10-phone test, the beacon stays on the Pi Zero 2 W.
- **C++20:** the newest standard that every target's stock compiler supports, Ubuntu 24.04's GCC 13 included. The minimums are GCC 13, Clang 18 (Android NDK r27), Xcode 26 and ESP-IDF 6.1.x.
- **Asio 1.32.0 on every target:** Espressif's component on the chip and upstream elsewhere, raised together. The chip build turns on IPv6, which the component requires.
- **Our own HTTP layer:** a module that knows nothing about games. It copies Express:
  - a single byte range gets a 206; several ranges get the whole file
  - ETag and Last-Modified headers, with 304 when the file hasn't changed
  - content types
  - pre-gzipped text
- **Testing the HTTP layer:** these are the minimum.
  - HTTP-level cases in the API suite that pass against Express first
  - libFuzzer on everything the layer parses
  - AddressSanitizer and UndefinedBehaviorSanitizer builds
  - a hard, tested limit on every resource
- **Other libraries and tools:**
  - nlohmann/json, used only as `ordered_json`
  - utf8proc, so names are trimmed, matched and sorted as Node does beyond ASCII
  - Catch2 v3
  - CMake with FetchContent, pinned to archive URLs and SHA-256 hashes, and no package manager
  - clang-format and clang-tidy 18
- **Build flags:** exceptions on and RTTI off on every target, so the Linux tests build what the chip runs.
- **iOS minimum:** `std::format` is allowed, so the app's minimum iOS rises to 16.4.

## Considered options

- **Boost.Beast on Boost.Asio:** Espressif's `esp-boost` marks its Asio as not validated, and it lacks Beast and three of Beast's dependencies. Using Beast everywhere except the chip would leave the chip's HTTP code outside the API suite.
- **cinatra and RESTinio:** both run on standalone Asio, but neither has been shown to work on a 32-bit chip, and RESTinio has open 32-bit build bugs. Other libraries were ruled out:
  - cpp-httplib doesn't support 32-bit chips
  - Mongoose is GPLv2
  - Crow has no event stream
- **Boost.JSON:** it was removed as a standalone library in Boost 1.79. glaze needs C++23 and Clang 19.
- **C++23:** it needs GCC 14, and NDK r27's libc++ lacks much of its library.
