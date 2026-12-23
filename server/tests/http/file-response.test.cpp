// How a file is sent, as Express's `send` sends it, through the connection seam with fake files.
#include <array>
#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <cstddef>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "fake-client.hpp"
#include "fake-files.hpp"
#include "http/connection.hpp"
#include "http/limits.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"

namespace lancade::http {
namespace {

using namespace std::chrono_literals;
using testing::FakeClient;
using testing::FakeFiles;
using testing::header;
using testing::kModifiedHeader;
using testing::raw_request;
using testing::reply;

/// The ten bytes of the fake video the range cases read.
constexpr std::string_view kVideo = "0123456789";

/// The ETag of a ten-byte file written at kModified, as Node's `etag` writes it.
constexpr std::string_view kVideoTag = R"(W/"a-b690b435e2")";

/// A file of more than two 16 KB pieces.
constexpr std::size_t kBigFile = 40000;

/**
 * @brief A router whose `GET /:name` sends the fake file `/site/<name>`.
 * @param files The fake files.
 * @return The router.
 */
Router site_router(const FakeFiles& files) {
  Router router;
  router.get("/:name", [&files](const Request& request) {
    return Response::file(request, files, "/site/" + std::string(request.param("name")));
  });
  return router;
}

/**
 * @brief A router whose `GET /video.mp4` sends the fake video.
 * @param files The fake files, to which `/site/video.mp4` is added.
 * @return The router.
 */
Router video_router(FakeFiles& files) {
  files.add("/site/video.mp4", std::string(kVideo));
  return site_router(files);
}

TEST_CASE("A file is sent with its type, length, ETag, Last-Modified, Accept-Ranges and caching") {
  FakeFiles files;
  const Router router = video_router(files);
  FakeClient client(router);

  const auto answer = reply(client.send(raw_request("GET /video.mp4 HTTP/1.1")));

  CHECK(answer.status == 200);
  CHECK(answer.body == kVideo);
  CHECK(header(answer, "Content-Type") == "video/mp4");
  CHECK(header(answer, "Content-Length") == "10");
  CHECK(header(answer, "ETag") == kVideoTag);
  CHECK(header(answer, "Last-Modified") == kModifiedHeader);
  CHECK(header(answer, "Accept-Ranges") == "bytes");
  CHECK(header(answer, "Cache-Control") == "public, max-age=0");
}

TEST_CASE("A client's fresh copy gets 304 with the default headers and no body or type") {
  FakeFiles files;
  Router router = video_router(files);
  router.default_header("X-Frame-Options", "DENY");
  FakeClient client(router);
  const auto status = [&client](const std::vector<std::string>& headers) {
    return reply(client.send(raw_request("GET /video.mp4 HTTP/1.1", headers))).status;
  };

  const auto fresh = reply(client.send(
      raw_request("GET /video.mp4 HTTP/1.1", {"If-None-Match: " + std::string(kVideoTag)})));

  CHECK(fresh.status == 304);
  CHECK(fresh.body.empty());
  CHECK(header(fresh, "ETag") == kVideoTag);
  CHECK(header(fresh, "X-Frame-Options") == "DENY");
  CHECK(header(fresh, "Content-Type").empty());
  // A list, the tag without its W/, or any tag: each names the copy the client holds.
  CHECK(status({R"(If-None-Match: "other", "a-b690b435e2")"}) == 304);
  CHECK(status({"If-None-Match: *"}) == 304);
  CHECK(status({R"(If-None-Match: "other")"}) == 200);
  CHECK(status({"If-Modified-Since: " + std::string(kModifiedHeader)}) == 304);
  CHECK(status({"If-Modified-Since: Sun, 06 Nov 1994 08:49:36 GMT"}) == 200);
  CHECK(status({"If-Modified-Since: yesterday"}) == 200);
  // A reload that asks past every cache.
  CHECK(status({"If-None-Match: *", "Cache-Control: max-age=0, no-cache"}) == 200);
}

TEST_CASE("A single, open-ended or suffix range gets 206 and that part, as Node reads ranges") {
  FakeFiles files;
  const Router router = video_router(files);
  FakeClient client(router);

  // Each range, and the part Node's `range-parser` reads from it.
  for (const auto& [range, part, body] : std::vector<std::array<std::string_view, 3>>{
           {"bytes=2-5", "2-5", "2345"},
           {"bytes=7-", "7-9", "789"},
           {"bytes=-3", "7-9", "789"},
           {"bytes=5", "5-9", "56789"},
           {" bytes= 2 - 5", "2-5", "2345"},
           {"bytes=0-99999999999999999999", "0-9", "0123456789"},
           {"bytes=5-2,2-5", "2-5", "2345"},
           {"bytes=0-1,2-3", "0-3", "0123"},
       }) {
    INFO(range);
    const auto answer = reply(
        client.send(raw_request("GET /video.mp4 HTTP/1.1", {"Range: " + std::string(range)})));
    CHECK(answer.status == 206);
    CHECK(answer.body == body);
    CHECK(header(answer, "Content-Range") == "bytes " + std::string(part) + "/10");
  }
}

TEST_CASE("Several ranges, or a unit other than bytes, get the whole file") {
  FakeFiles files;
  const Router router = video_router(files);
  FakeClient client(router);

  for (const auto* range : {"bytes=0-1,4-5", "items=2-5", "Bytes=2-5"}) {
    INFO(range);
    const auto answer = reply(
        client.send(raw_request("GET /video.mp4 HTTP/1.1", {"Range: " + std::string(range)})));
    CHECK(answer.status == 200);
    CHECK(answer.body == kVideo);
  }
}

TEST_CASE("A range no part of the file fits gets 416 range_not_satisfiable and the file's size") {
  FakeFiles files;
  const Router router = video_router(files);
  FakeClient client(router);

  for (const auto* range : {"bytes=10-", "bytes=8-2", "bytes=-0", "bytes=-11", "bytes=x-y"}) {
    INFO(range);
    const auto answer = reply(
        client.send(raw_request("GET /video.mp4 HTTP/1.1", {"Range: " + std::string(range)})));
    CHECK(answer.status == 416);
    CHECK(answer.body == R"({"error":"range_not_satisfiable"})");
    CHECK(header(answer, "Content-Type") == "application/json; charset=utf-8");
    CHECK(header(answer, "Content-Range") == "bytes */10");
  }
}

TEST_CASE("A range with an If-Range naming the file as it is gets 206, and any other the whole") {
  FakeFiles files;
  const Router router = video_router(files);
  FakeClient client(router);
  const auto status = [&client](std::string_view range, std::string_view if_range) {
    return reply(client.send(raw_request(
                     "GET /video.mp4 HTTP/1.1",
                     {"Range: " + std::string(range), "If-Range: " + std::string(if_range)})))
        .status;
  };

  CHECK(status("bytes=2-5", kVideoTag) == 206);
  CHECK(status("bytes=2-5", kModifiedHeader) == 206);
  CHECK(status("bytes=2-5", R"("stale")") == 200);
  CHECK(status("bytes=2-5", "Sun, 06 Nov 1994 08:49:36 GMT") == 200);
  // A stale copy gets the whole file even when the range wouldn't fit.
  CHECK(status("bytes=10-", R"("stale")") == 200);
}

TEST_CASE("HEAD gets a file's headers and length, and no body") {
  FakeFiles files;
  const Router router = video_router(files);
  FakeClient client(router);

  const auto head = reply(client.send(raw_request("HEAD /video.mp4 HTTP/1.1")), true);
  const auto get = reply(client.send(raw_request("GET /video.mp4 HTTP/1.1")));

  CHECK(head.status == 200);
  CHECK(head.headers == get.headers);
}

TEST_CASE("Gzipped bytes are sent gzipped whatever Accept-Encoding says, ranges counting them") {
  FakeFiles files;
  files.add("/site/app.js", "GZIPPED", true);
  const Router router = site_router(files);
  FakeClient client(router);
  const auto get = [&client](const std::string& line) {
    return reply(
        client.send(raw_request("GET /app.js HTTP/1.1", {"Accept-Encoding: identity", line})));
  };

  const auto whole = get("X-Range: none");
  const auto part = get("Range: bytes=1-2");
  const auto fresh = get("If-Modified-Since: " + std::string(kModifiedHeader));
  const auto refused = get("Range: bytes=7-");

  CHECK(whole.body == "GZIPPED");
  CHECK(header(whole, "Content-Encoding") == "gzip");
  CHECK(header(whole, "Vary") == "Accept-Encoding");
  CHECK(header(whole, "Content-Type") == "application/javascript; charset=UTF-8");
  CHECK(part.body == "ZI");
  CHECK(header(part, "Content-Range") == "bytes 1-2/7");
  CHECK(header(part, "Content-Encoding") == "gzip");
  CHECK(fresh.status == 304);
  CHECK(header(fresh, "Vary") == "Accept-Encoding");
  CHECK(header(fresh, "Content-Encoding").empty());
  CHECK(refused.status == 416);
  CHECK(header(refused, "Content-Encoding").empty());
}

TEST_CASE("A file is read 16 KB at a time, each piece once the one before is written") {
  FakeFiles files;
  files.add("/site/big.bin", std::string(kBigFile, 'x'));
  const Router router = site_router(files);
  FakeClient client(router);
  Connection& connection = client.connection();

  connection.receive(raw_request("GET /big.bin HTTP/1.1"), client.now());
  const std::string head = connection.take_output(client.now());

  CHECK(head.ends_with("\r\n\r\n"));
  CHECK(connection.take_output(client.now()).size() == kFileChunk);
  CHECK(connection.take_output(client.now()).size() == kFileChunk);
  CHECK(connection.take_output(client.now()).size() == kBigFile - 2 * kFileChunk);
  CHECK(connection.take_output(client.now()).empty());
}

TEST_CASE("A file send stalled for 60 s stays open, and 1 ms more closes it unwritten") {
  FakeFiles files;
  files.add("/site/big.bin", std::string(kBigFile, 'x'));
  const Router router = site_router(files);
  FakeClient at_limit(router);
  FakeClient stalled(router);

  for (FakeClient* client : {&at_limit, &stalled}) {
    client->connection().receive(raw_request("GET /big.bin HTTP/1.1"), client->now());
    CHECK_FALSE(client->connection().take_output(client->now()).empty());
  }
  at_limit.connection().tick(at_limit.now() + kStallLimit);
  stalled.connection().tick(stalled.now() + kStallLimit + 1ms);

  CHECK_FALSE(at_limit.connection().stalled());
  CHECK(at_limit.connection().take_output(at_limit.now()).size() == kFileChunk);
  CHECK(stalled.connection().stalled());
  CHECK(stalled.closed());
  // The driver closes at once, without waiting for the write.
  CHECK(next_step(stalled.connection(), true, false, stalled.now()).close);
}

TEST_CASE("A file cut short while it is sent closes the connection, so its length isn't misread") {
  FakeFiles files;
  files.add("/site/big.bin", std::string(kBigFile, 'x'));
  const Router router = site_router(files);
  FakeClient client(router);
  Connection& connection = client.connection();

  connection.receive(raw_request("GET /big.bin HTTP/1.1") + raw_request("GET /big.bin HTTP/1.1"),
                     client.now());
  CHECK_FALSE(connection.take_output(client.now()).empty());
  files.cut("/site/big.bin", 100);

  CHECK(connection.take_output(client.now()).size() == 100);
  CHECK(connection.take_output(client.now()).empty());
  CHECK(client.closed());
}

TEST_CASE("A file's type comes from its extension, in any case, as Node's `mime` names it") {
  const std::vector<std::pair<std::string, std::string_view>> types{
      {"index.HTML", "text/html; charset=UTF-8"},
      {"app.js", "application/javascript; charset=UTF-8"},
      {"app.css", "text/css; charset=UTF-8"},
      {"manifest.json", "application/json; charset=UTF-8"},
      {"robots.txt", "text/plain; charset=UTF-8"},
      {"logo.svg", "image/svg+xml"},
      {"icon.png", "image/png"},
      {"favicon.ico", "image/x-icon"},
      {"still.jpg", "image/jpeg"},
      {"still.jpeg", "image/jpeg"},
      {"lobby.webp", "image/webp"},
      {"video.mp4", "video/mp4"},
      {"LICENSE", "application/octet-stream"},
      {"archive.v1.bin", "application/octet-stream"},
  };
  FakeFiles files;
  const Router router = site_router(files);
  FakeClient client(router);

  for (const auto& [name, type] : types) {
    INFO(name);
    files.add("/site/" + name, "x");
    CHECK(header(reply(client.send(raw_request("GET /" + name + " HTTP/1.1"))), "Content-Type") ==
          type);
  }
}

}  // namespace
}  // namespace lancade::http
