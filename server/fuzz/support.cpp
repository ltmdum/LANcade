#include "support.hpp"

#include <algorithm>
#include <bit>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <string_view>

#include "fake-client.hpp"
#include "http/connection.hpp"
#include "http/limits.hpp"
#include "response-parser.hpp"

namespace lancade::fuzz {

void fail(std::string_view what) {
  std::fputs("Property failed: ", stderr);
  std::fwrite(what.data(), 1, what.size(), stderr);
  std::fputs("\n", stderr);
  std::abort();
}

void require(bool holds, std::string_view what) {
  if (!holds) {
    fail(what);
  }
}

std::string_view as_text(const std::uint8_t* data, std::size_t size) {
  return {std::bit_cast<const char*>(data), size};
}

std::string_view next_line(std::string_view& text) {
  const std::size_t end = std::min(text.find('\n'), text.size());
  const std::string_view line = text.substr(0, end);
  text.remove_prefix(std::min(end + 1, text.size()));
  return line;
}

std::string header_value(std::string_view text) {
  std::string value(text);
  std::ranges::replace_if(
      value,
      [](char byte) {
        const auto code = static_cast<unsigned char>(byte);
        return (code < 0x20 && code != '\t') || code == 0x7F;
      },
      ' ');
  return value;
}

Reply exchange(const http::Router& router, std::string_view target, std::string_view headers,
               std::size_t body_limit) {
  const http::TimePoint now;
  http::Connection connection(router, std::string(http::testing::kClientIp), now);
  connection.receive(std::string("GET ")
                         .append(target)
                         .append(" HTTP/1.1\r\nHost: lancade\r\n")
                         .append(headers)
                         .append("\r\n"),
                     now);
  http::testing::ResponseParser parser([] { return false; }, body_limit);
  for (std::string out = connection.take_output(now); !out.empty();
       out = connection.take_output(now)) {
    require(parser.parse(out), "the connection writes valid HTTP");
    if (auto done = parser.take(); !done.empty()) {
      return done.front();
    }
    if (parser.current().body.size() == body_limit) {
      return parser.current();
    }
  }
  fail("the connection answers");
}

}  // namespace lancade::fuzz
