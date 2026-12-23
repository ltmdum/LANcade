// The pinned libraries in cmake/dependencies.cmake build, link and run under the server's
// flags: C++20, exceptions on, RTTI off and, in the dev preset, ASan and UBSan.
#include <llhttp.h>

#include <asio/io_context.hpp>
#include <asio/post.hpp>
#include <catch2/catch_test_macros.hpp>
#include <nlohmann/json.hpp>
#include <string_view>

TEST_CASE("The pinned libraries parse a request, keep JSON key order and run a handler") {
  llhttp_settings_t settings{};
  llhttp_settings_init(&settings);
  llhttp_t parser{};
  llhttp_init(&parser, HTTP_REQUEST, &settings);
  constexpr std::string_view request = "GET /api/state HTTP/1.1\r\nHost: lancade\r\n\r\n";
  CHECK(llhttp_execute(&parser, request.data(), request.size()) == HPE_OK);
  CHECK(llhttp_get_method(&parser) == HTTP_GET);

  CHECK(nlohmann::ordered_json::parse(R"({"b":1,"a":2})").dump() == R"({"b":1,"a":2})");

  asio::io_context loop;
  bool ran = false;
  asio::post(loop, [&ran] { ran = true; });
  loop.run();
  CHECK(ran);
}
