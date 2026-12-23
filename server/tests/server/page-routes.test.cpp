// What browsers load: the built frontend and the invite links, then the 404s.
#include "server/page-routes.hpp"

#include <catch2/catch_test_macros.hpp>
#include <string>

#include "http/fake-client.hpp"
#include "http/fake-files.hpp"
#include "http/router.hpp"

namespace lancade {
namespace {

using http::testing::FakeClient;
using http::testing::FakeFiles;
using http::testing::header;
using http::testing::raw_request;
using http::testing::reply;

/// The built frontend's page.
constexpr const char* kPage = "<!doctype html><title>LANcade</title>";

/**
 * @brief Adds a built frontend: its page, a script, a root file and a file that isn't one.
 * @param files Where, in `dist/`.
 */
void add_built_frontend(FakeFiles& files) {
  files.add("dist/index.html", kPage);
  files.add("dist/assets/app.js", "run()");
  files.add("dist/favicon.png", "png");
  files.add("dist/notes.txt", "private");
}

/**
 * @brief Sends `GET` for a path, and parses the answer.
 * @param client The client.
 * @param path The path.
 * @return The answer.
 */
http::testing::Reply get(FakeClient& client, const std::string& path) {
  return reply(client.send(raw_request("GET " + path + " HTTP/1.1")));
}

TEST_CASE("The landing pages and invite links answer with the built frontend's page") {
  FakeFiles files;
  add_built_frontend(files);
  http::Router router;
  register_page_routes(router, files, "dist");
  FakeClient client(router);

  for (const auto* path : {"/", "/gm", "/p/ABCDEFGH", "/gm/ABCDEFGH"}) {
    INFO(path);
    const auto answer = get(client, path);
    CHECK(answer.status == 200);
    CHECK(header(answer, "Content-Type") == "text/html; charset=UTF-8");
    CHECK(answer.body == kPage);
  }
}

TEST_CASE("Built files are served from /assets and the root files list, and no others") {
  FakeFiles files;
  add_built_frontend(files);
  http::Router router;
  register_page_routes(router, files, "dist");
  FakeClient client(router);

  CHECK(get(client, "/assets/app.js").body == "run()");
  CHECK(get(client, "/favicon.png").body == "png");
  CHECK(get(client, "/notes.txt").status == 404);
  CHECK(get(client, "/robots.txt").status == 404);
}

TEST_CASE("Without a built frontend, the pages are not found") {
  FakeFiles files;
  add_built_frontend(files);
  http::Router router;
  register_page_routes(router, files, "");
  FakeClient client(router);

  CHECK(get(client, "/").status == 404);
}

TEST_CASE("An unknown API path gets a JSON 404, and any other path the text 404") {
  http::Router router;
  register_fallbacks(router);
  FakeClient client(router);

  const auto api = get(client, "/api/nothing");
  CHECK(api.status == 404);
  CHECK(api.body == R"({"error":"not_found"})");
  const auto page = reply(client.send(raw_request("POST /nothing HTTP/1.1")));
  CHECK(page.status == 404);
  CHECK(page.body == "Not found");
}

}  // namespace
}  // namespace lancade
