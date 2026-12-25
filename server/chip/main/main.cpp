// The chip build's program: a lancade::Server for the ESP32-S3, so building it links the whole
// library for the chip. CI builds it and never flashes it.
#include <optional>
#include <string>
#include <string_view>

#include "create-server.hpp"

/// ESP-IDF's entry point: runs the server with every setting at its default.
extern "C" void app_main() {
  lancade::Server server(
      [](std::string_view /*name*/) -> std::optional<std::string> { return std::nullopt; }, {});
  server.run();
}
