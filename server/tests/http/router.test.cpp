// How a Router picks the answer to a request, through the connection seam.
#include "http/router.hpp"

#include <catch2/catch_test_macros.hpp>
#include <stdexcept>
#include <string>
#include <utility>

#include "fake-client.hpp"
#include "fake-files.hpp"
#include "http/request.hpp"
#include "http/response.hpp"

namespace lancade::http {
namespace {

using testing::FakeClient;
using testing::FakeFiles;
using testing::header;
using testing::raw_request;
using testing::reply;

TEST_CASE("A route's JSON answer carries the router's default headers") {
  Router router;
  router.default_header("X-Frame-Options", "DENY");
  router.get("/health", [](const Request&) { return Response::json(200, {{"ok", true}}); });
  FakeClient client(router);

  const auto answer = reply(client.send(raw_request("GET /health HTTP/1.1")));

  CHECK(answer.status == 200);
  CHECK(header(answer, "Content-Type") == "application/json; charset=utf-8");
  CHECK(header(answer, "X-Frame-Options") == "DENY");
  CHECK(answer.body == R"({"ok":true})");
}

TEST_CASE("Routes are tried in the order added, and one that answers next passes the request on") {
  Router router;
  router.get("/order", [](const Request&) { return Response::next(); });
  router.get("/order", [](const Request&) { return Response::json(200, "second"); });
  router.get("/order", [](const Request&) { return Response::json(200, "third"); });
  FakeClient client(router);

  CHECK(reply(client.send(raw_request("GET /order HTTP/1.1"))).body == R"("second")");
}

TEST_CASE(
    "A route matches in any case, with or without one trailing slash, and decodes its parameters") {
  Router router;
  router.get("/p/:key", [](const Request& request) {
    return Response::json(200, {{"key", request.param("key")}});
  });
  FakeClient client(router);

  for (const auto* path : {"/P/Ab%20c", "/p/Ab%20c/"}) {
    INFO(path);
    CHECK(reply(client.send(raw_request(std::string("GET ") + path + " HTTP/1.1"))).body ==
          R"({"key":"Ab c"})");
  }
  for (const auto* path : {"/p/abc//", "/p/", "/p/a/b"}) {
    INFO(path);
    CHECK(reply(client.send(raw_request(std::string("GET ") + path + " HTTP/1.1"))).status == 404);
  }
}

TEST_CASE("A before handler answers ahead of every route and the fallback, or passes with next") {
  Router router;
  router.before([](const Request& request) {
    return request.client_ip() == "8.8.8.8" ? Response::text(403, "LAN access only")
                                            : Response::next();
  });
  router.get("/health", [](const Request&) { return Response::json(200, {{"ok", true}}); });
  router.fallback([](const Request&) { return Response::text(404, "Not found"); });
  FakeClient phone(router);
  FakeClient outsider(router, "8.8.8.8");

  CHECK(reply(phone.send(raw_request("GET /health HTTP/1.1"))).status == 200);
  CHECK(reply(outsider.send(raw_request("GET /health HTTP/1.1"))).body == "LAN access only");
  CHECK(reply(outsider.send(raw_request("GET /nope HTTP/1.1"))).status == 403);
}

TEST_CASE("A request no route answers, a wrong method included, gets the fallback's answer") {
  Router router;
  router.default_header("X-Frame-Options", "DENY");
  router.get("/api/state", [](const Request&) { return Response::json(200, {{"ok", true}}); });
  router.fallback([](const Request& request) {
    if (request.path() == "/pass") {
      return Response::next();
    }
    return request.path().starts_with("/api/") ? Response::json(404, {{"error", "not_found"}})
                                               : Response::text(404, "Not found");
  });
  FakeClient client(router);

  const auto wrong_method = reply(client.send(raw_request("POST /api/state HTTP/1.1")));
  const auto unknown = reply(client.send(raw_request("GET /nope HTTP/1.1")));
  const auto passed = reply(client.send(raw_request("GET /pass HTTP/1.1")));

  CHECK(wrong_method.status == 404);
  CHECK(wrong_method.body == R"({"error":"not_found"})");
  CHECK(header(wrong_method, "X-Frame-Options") == "DENY");
  CHECK(header(unknown, "Content-Type") == "text/html; charset=utf-8");
  CHECK(header(unknown, "X-Frame-Options") == "DENY");
  CHECK(passed.status == 404);
  CHECK(header(passed, "X-Frame-Options") == "DENY");
}

TEST_CASE("A handler that throws, or a parameter that can't be decoded, gets 500 internal_error") {
  Router router;
  router.default_header("X-Frame-Options", "DENY");
  router.get("/explode", [](const Request&) -> Response { throw std::runtime_error("boom"); });
  router.get("/p/:key", [](const Request&) { return Response::json(200, {{"ok", true}}); });
  FakeClient client(router);

  for (const auto* path : {"/explode", "/p/%E0%A4%A"}) {
    INFO(path);
    const auto answer = reply(client.send(raw_request(std::string("GET ") + path + " HTTP/1.1")));
    CHECK(answer.status == 500);
    CHECK(answer.body == R"({"error":"internal_error"})");
    CHECK(header(answer, "X-Frame-Options") == "DENY");
  }
}

/**
 * @brief Adds the fake files of a static folder, `/site/assets`, and the files beside it a
 * request might reach by escaping it.
 * @param files The fake files.
 */
void add_site(FakeFiles& files) {
  files.add("/site/index.html", "page");
  files.add("/site/assets/app.js", "app");
  files.add("/site/assets/.hidden.js", "hidden");
  files.add("/site/assets/a/b.js", "nested");
}

TEST_CASE("A static folder sends its files, at any case of its path, and passes on missing ones") {
  FakeFiles files;
  add_site(files);
  Router router;
  router.files("/assets", files, "/site/assets");
  router.get("/assets/missing.js", [](const Request&) { return Response::text(200, "next"); });
  FakeClient client(router);

  const auto app = reply(client.send(raw_request("GET /ASSETS/app.js HTTP/1.1")));
  const auto nested = reply(client.send(raw_request("GET /assets/a/b.js HTTP/1.1")));

  CHECK(app.body == "app");
  CHECK(header(app, "Content-Type") == "application/javascript; charset=UTF-8");
  CHECK(nested.body == "nested");
  CHECK(reply(client.send(raw_request("GET /assets/missing.js HTTP/1.1"))).body == "next");
  CHECK(reply(client.send(raw_request("POST /assets/app.js HTTP/1.1"))).status == 404);
}

TEST_CASE("A static folder refuses a way out, encoded separators, NUL, dotfiles and folders") {
  FakeFiles files;
  add_site(files);
  Router router;
  router.files("/assets", files, "/site/assets");
  FakeClient client(router);

  for (const auto* path :
       {"/assets/../index.html", "/assets/%2e%2e/index.html", "/assets/..%2findex.html",
        "/assets/a%2fb.js", "/assets/a%2Fb.js", "/assets/a%5cb.js", "/assets/a\\b.js",
        "/assets/app.js%00", "/assets/.hidden.js", "/assets/./app.js", "/assets/a//b.js",
        "/assets/app.js/", "/assets/%E0%A4%A", "/assets", "/assets/", "/assetsx/app.js"}) {
    INFO(path);
    CHECK(reply(client.send(raw_request(std::string("GET ") + path + " HTTP/1.1"))).body ==
          "Not found");
  }
}

TEST_CASE("A mounted router answers below its path with its own headers and 404, or passes on") {
  FakeFiles files;
  files.add("/docs/games/quickfire.html", "guide");
  Router docs;
  docs.default_header("Content-Security-Policy", "default-src 'none'");
  docs.files("/games", files, "/docs/games");
  docs.fallback([](const Request&) { return Response::text(404, "Not found"); });
  Router quiet;
  quiet.get("/", [](const Request&) { return Response::text(200, "quiet"); });
  Router router;
  router.default_header("Content-Security-Policy", "default-src 'self'");
  router.default_header("X-Frame-Options", "DENY");
  router.mount("/docs", std::move(docs));
  router.mount("/quiet", std::move(quiet));
  router.fallback([](const Request&) { return Response::json(404, {{"error", "outer"}}); });
  FakeClient client(router);
  const auto get = [&client](const std::string& line) {
    return reply(client.send(raw_request(line)));
  };

  const auto guide = get("GET /Docs/games/quickfire.html HTTP/1.1");
  const auto missing = get("POST /docs/missing HTTP/1.1");

  CHECK(guide.body == "guide");
  CHECK(header(guide, "Content-Security-Policy") == "default-src 'none'");
  CHECK(header(guide, "X-Frame-Options") == "DENY");
  CHECK(missing.body == "Not found");
  CHECK(header(missing, "Content-Security-Policy") == "default-src 'none'");
  CHECK(get("GET /quiet HTTP/1.1").body == "quiet");
  CHECK(get("GET /quiet/other HTTP/1.1").body == R"({"error":"outer"})");
  CHECK(get("GET /docsx HTTP/1.1").body == R"({"error":"outer"})");
}

}  // namespace
}  // namespace lancade::http
