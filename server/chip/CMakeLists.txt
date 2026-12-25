# A bare ESP-IDF project whose program creates a lancade::Server and runs it, built for the
# ESP32-S3 from the source export's component as the firmware builds it. CI's chip job builds it,
# so every push proves the whole library links for the chip. It's never flashed. Locally, after
# npm run export -w server and in ESP-IDF's environment, from LANcade/:
#   idf.py -C server/chip -B server/build/chip build
cmake_minimum_required(VERSION 3.22)

set(LANCADE_EXPORT ${CMAKE_CURRENT_LIST_DIR}/../build/release/export
  CACHE PATH "The source export to build, written by npm run export -w server")
set(EXTRA_COMPONENT_DIRS ${LANCADE_EXPORT}/esp-idf)
# In the build folder, so a changed sdkconfig.defaults takes effect in a new one.
set(SDKCONFIG ${CMAKE_BINARY_DIR}/sdkconfig)

include($ENV{IDF_PATH}/tools/cmake/project.cmake)
# Only main and what it needs.
idf_build_set_property(MINIMAL_BUILD ON)
project(lancade-chip)
