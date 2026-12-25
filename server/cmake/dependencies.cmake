# Every third-party library the server builds, pinned by archive URL and SHA-256. CI's
# FetchContent cache keys on this file, so a pin changes here and nowhere else.
include(FetchContent)

# Every build folder shares the downloaded archives, which CI caches. A download whose hash
# matches is never fetched again.
set(LANCADE_DOWNLOAD_DIR ${PROJECT_SOURCE_DIR}/build/downloads)

# The libraries lancade_server builds from, which the source export carries (cmake/export.cmake).
# The export sets LANCADE_THIRD_PARTY_DIR to its copies, so FetchContent uses them and downloads
# nothing.
set(LANCADE_LIBRARY_DEPENDENCIES asio llhttp nlohmann_json utf8proc)
if(DEFINED LANCADE_THIRD_PARTY_DIR)
  foreach(name IN LISTS LANCADE_LIBRARY_DEPENDENCIES)
    string(TOUPPER ${name} upper)
    set(FETCHCONTENT_SOURCE_DIR_${upper} ${LANCADE_THIRD_PARTY_DIR}/${name})
  endforeach()
endif()

# On ESP-IDF, the asio target below is Espressif's component of this Asio, pinned in
# esp-idf/lancade_server/idf_component.yml: change both pins in one commit.
FetchContent_Declare(asio
  URL https://github.com/chriskohlhoff/asio/archive/refs/tags/asio-1-32-0.tar.gz
  URL_HASH SHA256=f1b94b80eeb00bb63a3c8cef5047d4e409df4d8a3fe502305976965827d95672
  DOWNLOAD_DIR ${LANCADE_DOWNLOAD_DIR}/asio
  SYSTEM EXCLUDE_FROM_ALL)
FetchContent_Declare(llhttp
  URL https://github.com/nodejs/llhttp/archive/refs/tags/release/v9.5.0.tar.gz
  URL_HASH SHA256=956d68fbe263eecd774aadc4e8880fdb380526f712745ab4ee1402d251a3b362
  DOWNLOAD_DIR ${LANCADE_DOWNLOAD_DIR}/llhttp
  SYSTEM EXCLUDE_FROM_ALL)
FetchContent_Declare(nlohmann_json
  URL https://github.com/nlohmann/json/releases/download/v3.12.0/json.tar.xz
  URL_HASH SHA256=42f6e95cad6ec532fd372391373363b62a14af6d771056dbfc86160e6dfff7aa
  DOWNLOAD_DIR ${LANCADE_DOWNLOAD_DIR}/nlohmann_json
  SYSTEM EXCLUDE_FROM_ALL)
FetchContent_Declare(utf8proc
  URL https://github.com/JuliaStrings/utf8proc/archive/refs/tags/v2.12.0.tar.gz
  URL_HASH SHA256=f564011d38b2888d583d510b08e69ffa15aa117155db1b9b49ef1dfe1fa25111
  DOWNLOAD_DIR ${LANCADE_DOWNLOAD_DIR}/utf8proc
  SYSTEM EXCLUDE_FROM_ALL)
FetchContent_Declare(Catch2
  URL https://github.com/catchorg/Catch2/archive/refs/tags/v3.16.1.tar.gz
  URL_HASH SHA256=d16bd1b8b2364918bd472cb216394acb93bde6784890df0d91bccfb3f28d777d
  DOWNLOAD_DIR ${LANCADE_DOWNLOAD_DIR}/Catch2
  SYSTEM EXCLUDE_FROM_ALL)

set(LLHTTP_BUILD_SHARED_LIBS OFF)
set(LLHTTP_BUILD_STATIC_LIBS ON)
# utf8proc asks for CMake 3.10, older than these policies: with them its options take our values
# and MSVC builds it with our C runtime. It builds static, as UTF8PROC_STATIC tells its header.
set(CMAKE_POLICY_DEFAULT_CMP0077 NEW)
set(CMAKE_POLICY_DEFAULT_CMP0091 NEW)
set(UTF8PROC_INSTALL OFF)
FetchContent_MakeAvailable(${LANCADE_LIBRARY_DEPENDENCIES})

# Standalone Asio ships headers only, with no CMake of its own. ASIO_NO_TYPEID: RTTI is off.
# On ESP-IDF it's Espressif's component, which builds Asio for lwIP with ASIO_NO_TYPEID.
add_library(asio INTERFACE)
target_compile_definitions(asio INTERFACE ASIO_NO_DEPRECATED)
if(ESP_PLATFORM)
  target_link_libraries(asio INTERFACE idf::espressif__asio)
else()
  find_package(Threads REQUIRED)
  target_include_directories(asio SYSTEM INTERFACE ${asio_SOURCE_DIR}/asio/include)
  target_compile_definitions(asio INTERFACE ASIO_STANDALONE ASIO_NO_TYPEID
    $<$<PLATFORM_ID:Windows>:_WIN32_WINNT=0x0A00>)
  target_link_libraries(asio INTERFACE Threads::Threads)
endif()
