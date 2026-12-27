# lancade_server: an ESP-IDF component that builds LANcade's server library from the source export
# it's part of (export/esp-idf/lancade_server/), with what the library needs on the chip: lwIP,
# esp_fill_random (esp_hw_support) and Espressif's Asio component (idf_component.yml). A program
# adds export/esp-idf to EXTRA_COMPONENT_DIRS, requires lancade_server and includes
# create-server.hpp.
idf_component_register(REQUIRES lwip esp_hw_support espressif__asio)

# Espressif's Asio builds nothing without IPv6.
if(NOT CONFIG_COMPILER_CXX_EXCEPTIONS OR NOT CONFIG_LWIP_IPV6)
  message(FATAL_ERROR "lancade_server needs CONFIG_COMPILER_CXX_EXCEPTIONS and CONFIG_LWIP_IPV6")
endif()

# The export's own CMakeLists.txt, so the chip compiles the library as every other build does:
# with nothing installed (llhttp's install rules can't export the ESP-IDF libraries it links), and
# no C++20 modules to scan for. Only what the program links is built, so not the C interface.
set(CMAKE_SKIP_INSTALL_RULES ON)
set(CMAKE_CXX_SCAN_FOR_MODULES OFF)
set(build_type "${CMAKE_BUILD_TYPE}")
add_subdirectory(${COMPONENT_DIR}/../.. lancade_server EXCLUDE_FROM_ALL)
# llhttp's CMake sets a build type when there's none, whose flags (-O2 -DNDEBUG) would reach every
# source of the project; ESP-IDF sets those from sdkconfig.
if(build_type STREQUAL "")
  unset(CMAKE_BUILD_TYPE CACHE)
endif()

# ESP-IDF's headers use GCC extensions -Wpedantic reports, such as #include_next. The other builds
# check the library with it.
target_compile_options(lancade_options INTERFACE -Wno-pedantic)
target_link_libraries(lancade_server PRIVATE idf::lwip idf::esp_hw_support)
target_link_libraries(${COMPONENT_LIB} INTERFACE lancade_server)
