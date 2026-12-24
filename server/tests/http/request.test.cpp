// What a handler reads from a request's query, through the connection seam. The API suite's
// http/requests.test.ts pins the rest: a repeated or bracketed name, and the body.
#include "http/request.hpp"

#include <array>
#include <catch2/catch_test_macros.hpp>
#include <nlohmann/json.hpp>
#include <string>
#include <utility>

#include "fake-client.hpp"
#include "http/response.hpp"
#include "http/router.hpp"

namespace lancade::http {
namespace {

using testing::FakeClient;
using testing::raw_request;
using testing::reply;

TEST_CASE("A query value is decoded, and is missing for another name or one in encoded brackets") {
  Router router;
  router.get("/q", [](const Request& request) {
    const auto key = request.query("key");
    return Response::json(200, key ? nlohmann::ordered_json(*key) : nullptr);
  });
  FakeClient client(router);
  const std::array<std::pair<const char*, const char*>, 5> cases{{
      {"/q?key=a%20b+c", R"("a b c")"},
      {"/q?page=1&key", R"("")"},
      {"/q?key=%zz", R"("%zz")"},
      {"/q?keys=a", "null"},
      {"/q?key%5B%5D=a", "null"},
  }};

  for (const auto& [target, expected] : cases) {
    INFO(target);
    CHECK(reply(client.send(raw_request(std::string("GET ") + target + " HTTP/1.1"))).body ==
          expected);
  }
}

}  // namespace
}  // namespace lancade::http
