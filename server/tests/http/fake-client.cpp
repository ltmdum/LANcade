#include "fake-client.hpp"

#include <llhttp.h>

#include <catch2/catch_test_macros.hpp>
#include <cstddef>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace lancade::http::testing {
namespace {

/// What the response parser has read so far.
struct ParseState {
  bool head = false;
  std::vector<Reply> done;
  Reply current;
  std::string field;
  std::string value;
};

/**
 * @brief The parse state behind an llhttp parser.
 * @param parser The parser.
 * @return Its state.
 */
ParseState& state_of(llhttp_t* parser) { return *static_cast<ParseState*>(parser->data); }

/**
 * @brief The callbacks that collect each response's status, headers and body.
 * @return The settings, built once.
 */
const llhttp_settings_t& response_settings() {
  static const llhttp_settings_t settings = [] {
    llhttp_settings_t built{};
    llhttp_settings_init(&built);
    built.on_header_field = [](llhttp_t* parser, const char* at, std::size_t length) {
      state_of(parser).field.append(at, length);
      return 0;
    };
    built.on_header_value = [](llhttp_t* parser, const char* at, std::size_t length) {
      state_of(parser).value.append(at, length);
      return 0;
    };
    built.on_header_value_complete = [](llhttp_t* parser) {
      ParseState& state = state_of(parser);
      state.current.headers.emplace_back(std::exchange(state.field, {}),
                                         std::exchange(state.value, {}));
      return 0;
    };
    // 1 tells llhttp the response has no body, as the answer to a HEAD has none.
    built.on_headers_complete = [](llhttp_t* parser) { return state_of(parser).head ? 1 : 0; };
    built.on_body = [](llhttp_t* parser, const char* at, std::size_t length) {
      state_of(parser).current.body.append(at, length);
      return 0;
    };
    built.on_message_complete = [](llhttp_t* parser) {
      ParseState& state = state_of(parser);
      state.current.status = llhttp_get_status_code(parser);
      state.done.push_back(std::exchange(state.current, {}));
      return 0;
    };
    return built;
  }();
  return settings;
}

}  // namespace

std::string header(const Reply& reply, std::string_view name) {
  return std::string(find_field(reply.headers, name).value_or(""));
}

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
  ParseState state;
  state.head = head;
  llhttp_t parser{};
  llhttp_init(&parser, HTTP_RESPONSE, &response_settings());
  parser.data = &state;
  const llhttp_errno_t parsed = llhttp_execute(&parser, bytes.data(), bytes.size());
  INFO("Written: " << bytes);
  CHECK(parsed == HPE_OK);
  return std::move(state.done);
}

Reply reply(std::string_view bytes, bool head) {
  std::vector<Reply> all = replies(bytes, head);
  INFO("Written: " << bytes);
  REQUIRE(all.size() == 1);
  return std::move(all.front());
}

}  // namespace lancade::http::testing
