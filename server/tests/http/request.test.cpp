// What a handler reads from a request: its query and its body, through the connection seam.
#include "http/request.hpp"

#include <array>
#include <catch2/catch_test_macros.hpp>
#include <cstddef>
#include <nlohmann/json.hpp>
#include <string>
#include <string_view>
#include <utility>

#include "fake-client.hpp"
#include "http/limits.hpp"
#include "http/response.hpp"
#include "http/router.hpp"

namespace lancade::http {
namespace {

using testing::FakeClient;
using testing::header;
using testing::raw_request;
using testing::reply;

/**
 * @brief A router whose `POST /echo` answers with the body it read.
 * @return The router.
 */
Router echo_router() {
  Router router;
  router.default_header("X-Frame-Options", "DENY");
  router.post("/echo", [](const Request& request) { return Response::json(200, request.body()); });
  return router;
}

TEST_CASE("A query name is read once and decoded, and is missing when repeated or bracketed") {
  Router router;
  router.get("/q", [](const Request& request) {
    const auto key = request.query("key");
    return Response::json(200, key ? nlohmann::ordered_json(*key) : nullptr);
  });
  FakeClient client(router);
  const std::array<std::pair<const char*, const char*>, 8> cases{{
      {"/q?key=a%20b+c", R"("a b c")"},
      {"/q?page=1&key", R"("")"},
      {"/q?key=%zz", R"("%zz")"},
      {"/q?keys=a", "null"},
      {"/q?key=a&key=a", "null"},
      {"/q?key[]=a", "null"},
      {"/q?key[a]=a", "null"},
      {"/q?key%5B%5D=a", "null"},
  }};

  for (const auto& [target, expected] : cases) {
    INFO(target);
    CHECK(reply(client.send(raw_request(std::string("GET ") + target + " HTTP/1.1"))).body ==
          expected);
  }
}

TEST_CASE("A body is read as JSON only when sent as application/json, with any parameters") {
  const Router router = echo_router();
  FakeClient client(router);
  const std::string body = R"({"name":"Ada"})";
  const std::string chunked = "8\r\n{\"name\":\r\n6\r\n\"Ada\"}\r\n0\r\n\r\n";

  const auto as_text =
      client.send(raw_request("POST /echo HTTP/1.1", {"Content-Type: text/plain"}, body));
  const auto as_json = client.send(
      raw_request("POST /echo HTTP/1.1", {"Content-Type: application/json; charset=utf-8"}, body));
  const auto in_chunks =
      client.send(raw_request("POST /echo HTTP/1.1",
                              {"Content-Type: application/json", "Transfer-Encoding: chunked"}) +
                  chunked);

  CHECK(reply(as_text).body == "{}");
  CHECK(reply(as_json).body == body);
  CHECK(reply(in_chunks).body == body);
}

TEST_CASE("Malformed JSON, or JSON that isn't an object or array, gets 400 invalid_json") {
  const Router router = echo_router();
  FakeClient client(router);

  for (const auto* body : {R"({"name":)", R"("Ada")"}) {
    INFO(body);
    const auto answer = reply(
        client.send(raw_request("POST /echo HTTP/1.1", {"Content-Type: application/json"}, body)));
    CHECK(answer.status == 400);
    CHECK(answer.body == R"({"error":"invalid_json"})");
    CHECK(header(answer, "X-Frame-Options") == "DENY");
  }
}

TEST_CASE("A JSON body of exactly 10 KB is read, and one byte more gets 413 body_too_large") {
  const Router router = echo_router();
  FakeClient client(router);
  const auto body = [](std::size_t length) {
    return R"({"pad":")" + std::string(length - std::string_view(R"({"pad":""})").size(), 'a') +
           R"("})";
  };
  const auto send = [&client](const std::string& json) {
    return reply(
        client.send(raw_request("POST /echo HTTP/1.1", {"Content-Type: application/json"}, json)));
  };

  CHECK(send(body(kJsonBodyLimit)).status == 200);
  const auto refused = send(body(kJsonBodyLimit + 1));
  CHECK(refused.status == 413);
  CHECK(refused.body == R"({"error":"body_too_large"})");
}

TEST_CASE("A compressed JSON body gets 415 unsupported_encoding") {
  const Router router = echo_router();
  FakeClient client(router);

  const auto answer = reply(client.send(raw_request(
      "POST /echo HTTP/1.1", {"Content-Type: application/json", "Content-Encoding: gzip"}, "{}")));

  CHECK(answer.status == 415);
  CHECK(answer.body == R"({"error":"unsupported_encoding"})");
}

}  // namespace
}  // namespace lancade::http
