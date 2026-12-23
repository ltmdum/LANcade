// fuzz_query: each query name comes out as exactly one string, or as not a string. The input's
// first line is a name; each further line is one part of the query, by its first character:
// `p<value>` sends the name with a value, `b<inner>=<value>` sends it bracketed as `name[inner]`
// and `B...` as `name%5Binner%5D`, `o<name>=<value>` sends another name, and `r<bytes>` sends the
// bytes nearly as they are, behind a `~` no other name starts with. Names and values are
// percent-encoded as a browser's form is. The name is read as the one value sent with it, or as
// not a string when it is sent more than once or bracketed.
#include <algorithm>
#include <array>
#include <cstddef>
#include <cstdint>
#include <format>
#include <optional>
#include <string>
#include <string_view>
#include <utility>

#include "http/limits.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "support.hpp"

namespace lancade::fuzz {
namespace {

/**
 * @brief Turns bytes into UTF-8 text, so every name and value can be sent and decoded: ASCII
 * stays (but for `[`, `]` and `~` in names, which become `x`), and each other byte becomes a
 * character of two, three or four bytes.
 * @param bytes The bytes.
 * @param name Whether the text is a name.
 * @return The text.
 */
std::string utf8(std::string_view bytes, bool name) {
  std::string text;
  for (const char byte : bytes) {
    const auto code = static_cast<unsigned char>(byte);
    if (code < 0x80) {
      const bool kept = !name || std::string_view("[]~").find(byte) == std::string_view::npos;
      text += kept ? byte : 'x';
      continue;
    }
    // From U+00A0 to U+10F4B3, stepping over the surrogates, which UTF-8 can't hold.
    std::uint32_t point = 0xA0 + ((code - 0x80U) * 0x221DU);
    point += point >= 0xD800 && point < 0xE000 ? 0x800 : 0;
    const unsigned extra =
        1U + static_cast<unsigned>(point >= 0x800) + static_cast<unsigned>(point >= 0x10000);
    constexpr std::array<unsigned, 4> kLead{0, 0xC0, 0xE0, 0xF0};
    text += static_cast<char>(kLead.at(extra) | (point >> (6U * extra)));
    for (unsigned index = extra; index-- > 0;) {
      text += static_cast<char>(0x80U | ((point >> (6U * index)) & 0x3FU));
    }
  }
  return text;
}

/**
 * @brief Percent-encodes text as a browser encodes a form: unreserved characters stay, a space
 * becomes `+`, and every other byte an escape.
 * @param text The text.
 * @return It encoded.
 */
std::string encode(std::string_view text) {
  constexpr std::string_view kUnreserved = "-_.!~*'()";
  std::string encoded;
  for (const char byte : text) {
    const auto code = static_cast<unsigned char>(byte);
    if ((code >= '0' && code <= '9') || ((code | 0x20U) >= 'a' && (code | 0x20U) <= 'z') ||
        kUnreserved.find(byte) != std::string_view::npos) {
      encoded += byte;
    } else {
      encoded += byte == ' ' ? std::string("+") : std::format("%{:02X}", code);
    }
  }
  return encoded;
}

/**
 * @brief Makes bytes safe to send nearly as they are: bytes a request line can't hold (control
 * bytes, spaces and bytes past ASCII), and `&` and `#`, become `%`, which also makes escapes that
 * don't decode.
 * @param bytes The bytes.
 * @return The part, behind its `~`.
 */
std::string raw(std::string_view bytes) {
  std::string part = "~";
  for (const char byte : bytes) {
    const auto code = static_cast<unsigned char>(byte);
    part += code <= ' ' || code >= 0x7F || byte == '&' || byte == '#' ? '%' : byte;
  }
  return part;
}

/// The query the input builds, and what reading its name must give.
struct Query {
  /// The name read.
  std::string name;
  /// The query, without its `?`.
  std::string text;
  /// The values sent with the name alone, and whether it was sent bracketed.
  int plain = 0;
  bool bracketed = false;
  std::string value;
};

/**
 * @brief Adds one of the input's parts to the query.
 * @param query The query.
 * @param line The part, as the input writes it.
 */
void add_part(Query& query, std::string_view line) {
  const char kind = line.empty() ? ' ' : line.front();
  const std::string_view rest = line.substr(std::min<std::size_t>(1, line.size()));
  const std::size_t equals = rest.find('=');
  // Another name, or what goes between brackets: neither holds a bracket.
  const std::string before = utf8(rest.substr(0, equals), true);
  const std::string after =
      utf8(equals == std::string_view::npos ? "" : rest.substr(equals + 1), false);
  std::string part;
  if (kind == 'p' || (kind == 'o' && before == query.name)) {
    ++query.plain;
    query.value = kind == 'p' ? utf8(rest, false) : after;
    part = encode(query.name) + "=" + encode(query.value);
  } else if (kind == 'b' || kind == 'B') {
    query.bracketed = true;
    const bool literal = kind == 'b';
    part = std::format("{}{}{}{}={}", encode(query.name), literal ? "[" : "%5B", encode(before),
                       literal ? "]" : "%5D", encode(after));
  } else if (kind == 'o') {
    part = encode(before) + "=" + encode(after);
  } else if (kind == 'r') {
    part = raw(rest);
  } else {
    return;
  }
  query.text += (query.text.empty() ? "" : "&") + part;
}

}  // namespace
}  // namespace lancade::fuzz

/**
 * @brief Builds the input's query, sends it, and checks what its name reads as.
 * @param data The input.
 * @param size Its length.
 * @return 0, or -1 for a query too long to send, so libFuzzer drops it.
 */
extern "C" int LLVMFuzzerTestOneInput(const std::uint8_t* data, std::size_t size) {
  using namespace lancade;
  std::string_view input = fuzz::as_text(data, size);
  fuzz::Query query;
  query.name = fuzz::utf8(fuzz::next_line(input), true);
  query.name = query.name.empty() ? "key" : query.name;
  while (!input.empty()) {
    fuzz::add_part(query, fuzz::next_line(input));
  }
  if (query.text.size() > http::kHeadLimit / 2) {
    return -1;
  }
  std::optional<std::optional<std::string>> read;
  http::Router router;
  router.get("/q", [&read, &query](const http::Request& request) {
    read = request.query(query.name);
    return http::Response::empty(204);
  });
  const fuzz::Reply reply = fuzz::exchange(router, "/q?" + query.text, "");
  if (reply.status != 204 || !read) {
    fuzz::fail("a query a browser could send is read");
  }
  const bool one = query.plain == 1 && !query.bracketed;
  fuzz::require(*read == (one ? std::optional(std::move(query.value)) : std::nullopt),
                "a name sent once is read as its value, and otherwise as not a string");
  return 0;
}
