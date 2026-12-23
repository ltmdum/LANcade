// What the fuzz targets share: failing so libFuzzer keeps the input, reading the input's text
// fields, and sending one request through the connection seam.
#pragma once

#include <cstddef>
#include <cstdint>
#include <string>
#include <string_view>

#include "http/router.hpp"
#include "response-parser.hpp"

namespace lancade::fuzz {

using http::testing::Reply;

/**
 * @brief Fails the run: prints the property that failed and aborts, so libFuzzer reports a crash
 * and saves the input.
 * @param what The property, for the report.
 */
[[noreturn]] void fail(std::string_view what);

/**
 * @brief Fails the run when a property doesn't hold.
 * @param holds Whether the property holds.
 * @param what The property, for the report.
 */
void require(bool holds, std::string_view what);

/**
 * @brief The fuzz input, as text.
 * @param data The input's bytes.
 * @param size How many there are.
 * @return The same bytes, as text.
 */
[[nodiscard]] std::string_view as_text(const std::uint8_t* data, std::size_t size);

/**
 * @brief Takes the next line of the input: the text up to a newline, which is dropped.
 * @param text The input left; the line and its newline are removed from it.
 * @return The line; all of `text` when no newline is left.
 */
[[nodiscard]] std::string_view next_line(std::string_view& text);

/**
 * @brief Makes text safe as a header value: control bytes other than tab become spaces, so the
 * request still parses, and the value reaches the router as sent but for the spaces and tabs
 * the parser trims from its ends.
 * @param text The text.
 * @return The value.
 */
[[nodiscard]] std::string header_value(std::string_view text);

/**
 * @brief Sends one `GET` through a new connection to a router, and reads its response.
 * @param router The router.
 * @param target The request target, such as `/file?x=1`.
 * @param headers Header lines, each ending in CRLF; `Host` is added.
 * @param body_limit How many bytes of the body to read; a longer body is cut there.
 * @return The response: its head, and its body up to the limit. Fails the run when the
 * connection writes something that isn't HTTP, or no response.
 */
[[nodiscard]] Reply exchange(const http::Router& router, std::string_view target,
                             std::string_view headers, std::size_t body_limit = 1024);

}  // namespace lancade::fuzz
