// What each kind of response writes, through the connection seam.
#include "http/response.hpp"

#include <catch2/catch_test_macros.hpp>

#include "fake-client.hpp"
#include "http/request.hpp"
#include "http/router.hpp"

namespace lancade::http {
namespace {

using testing::FakeClient;
using testing::header;
using testing::raw_request;
using testing::reply;

TEST_CASE("A redirect answers 302 with its location") {
  Router router;
  router.get("/gm/:key",
             [](const Request&) { return Response::redirect("/p/abc?newGameMaster=Ada"); });
  FakeClient client(router);

  const auto answer = reply(client.send(raw_request("GET /gm/old HTTP/1.1")));

  CHECK(answer.status == 302);
  CHECK(header(answer, "Location") == "/p/abc?newGameMaster=Ada");
}

TEST_CASE("An empty 204 answer has no type, length or body") {
  Router router;
  router.post("/api/heartbeat", [](const Request&) { return Response::empty(204); });
  FakeClient client(router);

  const auto answer = reply(client.send(raw_request("POST /api/heartbeat HTTP/1.1")));

  CHECK(answer.status == 204);
  CHECK(header(answer, "Content-Type").empty());
  CHECK(header(answer, "Content-Length").empty());
}

TEST_CASE("A header that would break the response's lines makes its handler fail with 500") {
  Router router;
  router.get("/split", [](const Request&) {
    return Response::text(200, "ok").header("Location", "/\r\nSet-Cookie: stolen=1");
  });
  FakeClient client(router);

  const auto answer = reply(client.send(raw_request("GET /split HTTP/1.1")));

  CHECK(answer.status == 500);
  CHECK(header(answer, "Set-Cookie").empty());
}

TEST_CASE("A status the server has no reason phrase for makes its handler fail with 500") {
  Router router;
  router.get("/unlisted", [](const Request&) { return Response::empty(299); });
  FakeClient client(router);

  const auto answer = reply(client.send(raw_request("GET /unlisted HTTP/1.1")));

  CHECK(answer.status == 500);
}

}  // namespace
}  // namespace lancade::http
