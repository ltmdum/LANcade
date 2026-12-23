// How a connection reads requests and writes responses, within its limits, on fake time.
#include "http/connection.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <cstddef>
#include <cstdint>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "fake-client.hpp"
#include "http/limits.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"

namespace lancade::http {
namespace {

using namespace std::chrono_literals;
using testing::FakeClient;
using testing::header;
using testing::raw_request;
using testing::replies;
using testing::reply;

/**
 * @brief A router with one JSON route, `GET /health`.
 * @return The router.
 */
Router health_router() {
  Router router;
  router.get("/health", [](const Request&) { return Response::json(200, {{"ok", true}}); });
  return router;
}

/**
 * @brief A `GET /health` whose head Node counts as exactly so many bytes: the target, and each
 * header's name and value, padded by an `X-Pad` header.
 * @param counted The bytes counted.
 * @return The request's bytes.
 */
std::string head_counted(std::size_t counted) {
  const std::size_t fixed = std::string_view("/healthHostlancadeX-Pad").size();
  return raw_request("GET /health HTTP/1.1", {"X-Pad: " + std::string(counted - fixed, 'a')});
}

/**
 * @brief A `GET /health` with so many header lines, `Host` among them.
 * @param count How many.
 * @return The request's bytes.
 */
std::string header_lines(std::size_t count) {
  std::vector<std::string> headers;
  for (std::size_t index = 1; index < count; ++index) {
    headers.push_back("X-" + std::to_string(index) + ": 1");
  }
  return raw_request("GET /health HTTP/1.1", headers);
}

/// A body handed out a piece at a time, as a file or event stream is.
class Pieces final : public BodySource {
 public:
  /**
   * @brief A body of some pieces.
   * @param pieces The pieces, in order.
   * @param length The length to announce, or nullopt to send it chunked.
   */
  Pieces(std::vector<std::string> pieces, std::optional<std::uint64_t> length)
      : pieces_(std::move(pieces)), length_(length) {}

  [[nodiscard]] std::optional<std::uint64_t> length() const override { return length_; }

  bool pull(std::string& out) override {
    out += pieces_.at(pulls_++);
    return pulls_ < pieces_.size();
  }

  void stop() noexcept override { stopped_ = true; }

  /**
   * @brief How many pieces the connection pulled.
   * @return The count.
   */
  [[nodiscard]] std::size_t pulls() const { return pulls_; }

  /**
   * @brief Whether the connection stopped the body.
   * @return True once it did.
   */
  [[nodiscard]] bool stopped() const { return stopped_; }

 private:
  std::vector<std::string> pieces_;
  std::optional<std::uint64_t> length_;
  std::size_t pulls_ = 0;
  bool stopped_ = false;
};

/**
 * @brief A router whose `GET /stream` answers with a streamed body, and `GET /health` with JSON.
 * @param body The streamed body.
 * @return The router.
 */
Router stream_router(const std::shared_ptr<Pieces>& body) {
  Router router = health_router();
  router.get("/stream", [body](const Request&) { return Response::streamed(200, body); });
  return router;
}

TEST_CASE("HEAD on a GET route gets its headers and length, and no body") {
  const Router router = health_router();
  FakeClient client(router);

  const auto head = reply(client.send(raw_request("HEAD /health HTTP/1.1")), true);
  const auto get = reply(client.send(raw_request("GET /health HTTP/1.1")));

  CHECK(head.status == 200);
  CHECK(header(head, "Content-Type") == "application/json; charset=utf-8");
  CHECK(header(head, "Content-Length") == "11");
  CHECK(get.body == R"({"ok":true})");
}

TEST_CASE("Requests on one connection are answered in order, sent one at a time or together") {
  const Router router = health_router();
  FakeClient client(router);

  const auto alone = replies(client.send(raw_request("GET /health HTTP/1.1")));
  const auto together =
      replies(client.send(raw_request("GET /nope HTTP/1.1") + raw_request("GET /health HTTP/1.1")));

  REQUIRE(alone.size() == 1);
  CHECK(header(alone[0], "Connection") == "keep-alive");
  REQUIRE(together.size() == 2);
  CHECK(together[0].status == 404);
  CHECK(together[1].status == 200);
  CHECK_FALSE(client.closed());
}

TEST_CASE("An HTTP/1.0 request is answered with Connection: close, then the connection closes") {
  const Router router = health_router();
  FakeClient client(router);

  const auto answer = reply(client.send(raw_request("GET /health HTTP/1.0")));

  CHECK(header(answer, "Connection") == "close");
  CHECK(client.closed());
}

TEST_CASE("A head Node counts as one byte under 16 KB is read, and at 16 KB gets 431 and a close") {
  const Router router = health_router();
  FakeClient under(router);
  FakeClient at(router);

  CHECK(reply(under.send(head_counted(kHeadLimit - 1))).status == 200);
  CHECK(reply(at.send(head_counted(kHeadLimit))).status == 431);
  CHECK(at.closed());
}

TEST_CASE("A head of 100 header lines is read, and of 101 gets 431 and a close") {
  const Router router = health_router();
  FakeClient at(router);
  FakeClient past(router);

  CHECK(reply(at.send(header_lines(kHeaderCountLimit))).status == 200);
  CHECK(reply(past.send(header_lines(kHeaderCountLimit + 1))).status == 431);
  CHECK(past.closed());
}

TEST_CASE("A request that isn't HTTP gets 400 and a close") {
  const Router router = health_router();
  FakeClient client(router);

  CHECK(reply(client.send("GET /health HTTP/1.1\r\nBad Header\r\n\r\n")).status == 400);
  CHECK(client.closed());
}

TEST_CASE("A connection waits 5 s for its next request, and closes 1 ms later") {
  const Router router = health_router();
  FakeClient client(router);
  client.send(raw_request("GET /health HTTP/1.1"));

  CHECK(client.wait(kIdleLimit).empty());
  CHECK_FALSE(client.closed());
  CHECK(client.wait(1ms).empty());
  CHECK(client.closed());
}

TEST_CASE("A head may take 10 s from its first byte, and 1 ms more gets 408 and a close") {
  const Router router = health_router();
  FakeClient in_time(router);
  FakeClient late(router);
  const std::string request = raw_request("GET /health HTTP/1.1");
  const std::string start = request.substr(0, 5);

  in_time.send(start);
  in_time.wait(kHeadTimeLimit);
  late.send(start);

  CHECK(reply(in_time.send(request.substr(5))).status == 200);
  CHECK(reply(late.wait(kHeadTimeLimit + 1ms)).status == 408);
  CHECK(late.closed());
}

TEST_CASE("A whole request may take 30 s from its first byte, and 1 ms more gets 408 and a close") {
  Router router;
  router.post("/echo", [](const Request&) { return Response::json(200, {{"ok", true}}); });
  FakeClient in_time(router);
  FakeClient late(router);
  const std::string head = raw_request("POST /echo HTTP/1.1", {"Content-Length: 2"});

  in_time.send(head);
  in_time.wait(kRequestTimeLimit);
  late.send(head);

  CHECK(reply(in_time.send("{}")).status == 200);
  CHECK(reply(late.wait(kRequestTimeLimit + 1ms)).status == 408);
  CHECK(late.closed());
}

TEST_CASE("A streamed body is pulled as its output is written, and the next request waits for it") {
  const auto body = std::make_shared<Pieces>(std::vector<std::string>{"ab", "cd"}, 4);
  const Router router = stream_router(body);
  FakeClient client(router);
  Connection& connection = client.connection();

  connection.receive(raw_request("GET /stream HTTP/1.1") + raw_request("GET /health HTTP/1.1"),
                     client.now());
  const std::string head = connection.take_output(client.now());

  CHECK(body->pulls() == 0);
  CHECK(connection.take_output(client.now()) == "ab");
  CHECK(connection.take_output(client.now()) == "cd");
  CHECK(header(reply(head + "abcd"), "Content-Length") == "4");
  CHECK(reply(connection.take_output(client.now())).status == 200);
}

TEST_CASE("A streamed body of unknown length is sent in chunks") {
  const auto body = std::make_shared<Pieces>(std::vector<std::string>{"ab", "cd"}, std::nullopt);
  const Router router = stream_router(body);
  FakeClient client(router);

  const auto answer = reply(client.send(raw_request("GET /stream HTTP/1.1")));

  CHECK(header(answer, "Transfer-Encoding") == "chunked");
  CHECK(answer.body == "abcd");
}

TEST_CASE(
    "A streamed body is stopped unsent when the request is HEAD, or the client leaves first") {
  const auto headed = std::make_shared<Pieces>(std::vector<std::string>{"ab"}, 2);
  const auto left = std::make_shared<Pieces>(std::vector<std::string>{"ab", "cd"}, 4);
  const Router head_router = stream_router(headed);
  const Router leave_router = stream_router(left);
  FakeClient head_client(head_router);
  {
    FakeClient leaving(leave_router);
    leaving.connection().receive(raw_request("GET /stream HTTP/1.1"), leaving.now());
    CHECK_FALSE(leaving.connection().take_output(leaving.now()).empty());
  }

  CHECK(reply(head_client.send(raw_request("HEAD /stream HTTP/1.1")), true).status == 200);
  CHECK(headed->pulls() == 0);
  CHECK(headed->stopped());
  CHECK(left->stopped());
}

}  // namespace
}  // namespace lancade::http
