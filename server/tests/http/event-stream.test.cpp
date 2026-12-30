// How an event stream opens, carries events and ends, through the connection seam on fake time.
#include "http/event-stream.hpp"

#include <catch2/catch_test_macros.hpp>
#include <catch2/matchers/catch_matchers_string.hpp>
#include <chrono>
#include <stdexcept>
#include <string>
#include <string_view>
#include <vector>

#include "fake-client.hpp"
#include "http/connection.hpp"
#include "http/limits.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"

namespace lancade::http {
namespace {

using namespace std::chrono_literals;
using Catch::Matchers::ContainsSubstring;
using testing::FakeClient;
using testing::header;
using testing::raw_request;
using testing::replies;
using testing::reply;

/// The request that opens a stream.
const std::string kOpen = raw_request("GET /api/events HTTP/1.1");

/// The body a stream opened by `events_router` starts with: the newline, then its first event.
constexpr std::string_view kOpening = "\nevent: state\ndata: 1\n\n";

/**
 * @brief A router whose `GET /api/events` opens a stream, sends it a `state` event and keeps it,
 * as the core does, and whose `GET /health` answers JSON.
 * @param opened Where each stream opened is kept, in order.
 * @param closes Counts every stream's `on_close` calls.
 * @return The router.
 */
Router events_router(std::vector<EventStream>& opened, int& closes) {
  Router router;
  router.get("/api/events", [&opened, &closes](const Request&) {
    const EventStream stream;
    stream.on_close([&closes] { ++closes; });
    stream.send("state", "1");
    opened.push_back(stream);
    return Response::event_stream(stream);
  });
  router.get("/health", [](const Request&) { return Response::json(200, {{"ok", true}}); });
  return router;
}

TEST_CASE("An event stream opens with its headers and a newline, then carries each event sent") {
  std::vector<EventStream> opened;
  int closes = 0;
  const Router router = events_router(opened, closes);
  FakeClient client(router);

  std::string written = client.send(kOpen);
  const EventStream copy = opened.at(0);
  copy.send("handover", R"({"playerUrl":"/p/abc"})");
  opened.at(0).close();
  written += client.drain();

  const auto answer = reply(written);
  CHECK(answer.status == 200);
  CHECK(header(answer, "Content-Type") == "text/event-stream");
  CHECK(header(answer, "Cache-Control") == "no-store");
  CHECK(header(answer, "X-Accel-Buffering") == "no");
  CHECK(answer.body ==
        std::string(kOpening) + "event: handover\ndata: {\"playerUrl\":\"/p/abc\"}\n\n");
}

TEST_CASE(
    "A closed stream takes no more events, calls on_close once soon after, and frees its "
    "connection") {
  std::vector<EventStream> opened;
  int closes = 0;
  const Router router = events_router(opened, closes);
  FakeClient client(router);
  std::string written = client.send(kOpen);

  opened.at(0).close();
  opened.at(0).send("state", "2");
  opened.at(0).close();
  const int closes_inside = closes;
  written += client.drain();

  CHECK(closes_inside == 0);
  CHECK(closes == 1);
  CHECK(reply(written).body == kOpening);
  CHECK(reply(client.send(raw_request("GET /health HTTP/1.1"))).status == 200);
}

TEST_CASE("When the phone leaves, its stream calls on_close once and its handle goes inert") {
  std::vector<EventStream> opened;
  int closes = 0;
  const Router router = events_router(opened, closes);
  {
    FakeClient phone(router);
    phone.send(kOpen);
  }

  opened.at(0).send("state", "2");
  opened.at(0).close();

  CHECK(closes == 1);
}

TEST_CASE("A stream whose response is never sent calls on_close") {
  int closes = 0;
  Router router;
  router.get("/api/events", [&closes](const Request&) -> Response {
    const EventStream stream;
    stream.on_close([&closes] { ++closes; });
    const Response opening = Response::event_stream(stream);
    throw std::runtime_error("The handler failed after opening a stream");
  });
  FakeClient client(router);

  CHECK(reply(client.send(kOpen)).status == 500);
  CHECK(closes == 1);
}

TEST_CASE("An open stream sends a heartbeat comment every 30 s") {
  std::vector<EventStream> opened;
  int closes = 0;
  const Router router = events_router(opened, closes);
  FakeClient client(router);
  std::string written = client.send(kOpen);

  const std::string early = client.wait(kHeartbeatInterval - 1ms);
  written += client.wait(1ms);
  written += client.wait(kHeartbeatInterval);
  opened.at(0).close();
  written += client.drain();

  CHECK(early.empty());
  CHECK(reply(written).body == std::string(kOpening) + ":heartbeat\n\n:heartbeat\n\n");
}

TEST_CASE("A stream whose phone stops reading ends 60 s after its last write, not at a heartbeat") {
  std::vector<EventStream> opened;
  int closes = 0;
  const Router router = events_router(opened, closes);
  FakeClient client(router);
  Connection& connection = client.connection();
  connection.receive(kOpen, client.now());
  CHECK_FALSE(connection.take_output(client.now()).empty());

  // Ticked at its deadline, as the driver does.
  const auto heartbeat = connection.deadline();
  connection.tick(heartbeat.value_or(client.now()));
  const bool stalled_at_heartbeat = connection.stalled();
  connection.tick(client.now() + kStallLimit + 1ms);

  CHECK(heartbeat == client.now() + kHeartbeatInterval);
  CHECK_FALSE(stalled_at_heartbeat);
  CHECK(connection.stalled());
  CHECK(closes == 1);
}

TEST_CASE(
    "A stream 64 KB behind skips heartbeats, and the next event replaces the unsent ones, so the "
    "phone gets the newest; closed unread, its on_close is due at once") {
  std::vector<EventStream> opened;
  int closes = 0;
  const Router router = events_router(opened, closes);
  FakeClient client(router);
  std::string written = client.send(kOpen);
  const std::string data(kEventBacklogLimit - std::string_view("event: e\ndata: \n\n").size(), 'a');

  opened.at(0).send("e", data);
  // The phone reads nothing, but the driver ticks the connection when its deadline is due.
  client.connection().tick(client.now() + kHeartbeatInterval);
  opened.at(0).send("state", "2");
  const int closes_behind = closes;
  opened.at(0).close();
  const auto due = client.connection().deadline();
  client.connection().tick(client.now());
  const int closes_unread = closes;
  written += client.drain();

  CHECK(closes_behind == 0);
  CHECK(due.value_or(TimePoint::max()) <= client.now());
  CHECK(closes_unread == 1);
  CHECK(reply(written).body == std::string(kOpening) + "event: state\ndata: 2\n\n");
}

TEST_CASE("An event over 64 KB on its own ends its stream at once, unsent") {
  std::vector<EventStream> opened;
  int closes = 0;
  const Router router = events_router(opened, closes);
  FakeClient client(router);
  std::string written = client.send(kOpen);
  const std::string data(kEventBacklogLimit - std::string_view("event: e\ndata: \n\n").size() + 1,
                         'a');

  opened.at(0).send("e", data);
  // The phone reads nothing, but the driver ticks the connection when its deadline is due.
  client.connection().tick(client.now());
  const int closes_unread = closes;
  written += client.drain();

  CHECK(closes_unread == 1);
  CHECK(reply(written).body == kOpening);
}

TEST_CASE("A stream wakes its connection's driver when an event or its end is ready to write") {
  std::vector<EventStream> opened;
  int closes = 0;
  const Router router = events_router(opened, closes);
  FakeClient client(router);
  int wakes = 0;
  client.connection().on_wake([&wakes] { ++wakes; });
  client.send(kOpen);

  opened.at(0).send("state", "2");
  const int wakes_sent = wakes;
  const std::string written = client.drain();
  opened.at(0).close();

  CHECK(wakes_sent == 1);
  CHECK_THAT(written, ContainsSubstring("event: state\ndata: 2\n\n"));
  CHECK(wakes == 2);
}

TEST_CASE(
    "A connection reads while a stream is open, to hear the phone leave, and holds a request "
    "sent meanwhile until the stream ends") {
  std::vector<EventStream> opened;
  int closes = 0;
  const Router router = events_router(opened, closes);
  FakeClient client(router);
  std::string written = client.send(kOpen);

  const bool reads_open = client.connection().wants_input();
  const std::string meanwhile = client.send(raw_request("GET /health HTTP/1.1"));
  const bool reads_holding = client.connection().wants_input();
  opened.at(0).close();
  written += client.drain();

  CHECK(reads_open);
  CHECK(meanwhile.empty());
  CHECK_FALSE(reads_holding);
  const auto answers = replies(written);
  REQUIRE(answers.size() == 2);
  CHECK(answers[1].body == R"({"ok":true})");
}

}  // namespace
}  // namespace lancade::http
