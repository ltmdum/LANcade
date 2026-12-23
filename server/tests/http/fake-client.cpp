#include "fake-client.hpp"

#include <catch2/catch_test_macros.hpp>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace lancade::http::testing {

FakeClient::FakeClient(const Router& router, std::string ip)
    : connection_(router, std::move(ip), now_) {}

std::string FakeClient::send(std::string_view bytes) {
  connection_.receive(bytes, now_);
  return drain();
}

std::string FakeClient::wait(Clock::duration duration) {
  now_ += duration;
  connection_.tick(now_);
  return drain();
}

bool FakeClient::closed() const { return connection_.closing(); }

TimePoint FakeClient::now() const { return now_; }

Connection& FakeClient::connection() { return connection_; }

std::string FakeClient::drain() {
  std::string written;
  for (std::string out = connection_.take_output(now_); !out.empty();
       out = connection_.take_output(now_)) {
    written += out;
  }
  return written;
}

std::string raw_request(std::string_view line, const std::vector<std::string>& headers,
                        std::optional<std::string_view> body) {
  std::string bytes = std::string(line) + "\r\nHost: lancade\r\n";
  for (const std::string& header : headers) {
    bytes += header + "\r\n";
  }
  if (body) {
    bytes += "Content-Length: " + std::to_string(body->size()) + "\r\n";
  }
  bytes += "\r\n";
  bytes += body.value_or("");
  return bytes;
}

std::vector<Reply> replies(std::string_view bytes, bool head) {
  ResponseParser parser([head] { return head; });
  INFO("Written: " << bytes);
  CHECK(parser.parse(bytes));
  return parser.take();
}

Reply reply(std::string_view bytes, bool head) {
  std::vector<Reply> all = replies(bytes, head);
  INFO("Written: " << bytes);
  REQUIRE(all.size() == 1);
  return std::move(all.front());
}

}  // namespace lancade::http::testing
