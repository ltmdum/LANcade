// Conditional requests for files, as Express's `send` and `fresh` answer them, and the HTTP
// dates they compare.
#pragma once

#include <chrono>
#include <optional>
#include <string>
#include <string_view>

#include "http/request.hpp"

namespace lancade::http {

/// What tells one version of a file from another, as conditional requests name it.
struct Validators {
  /// Its ETag, such as `W/"a-b690b435e2"`.
  std::string etag;
  /// Its `Last-Modified`, an HTTP date.
  std::string last_modified;
};

/**
 * @brief Writes a time as an HTTP date, as JavaScript's `toUTCString` does.
 * @param time The time; anything under a second is dropped.
 * @return The date, such as `Sun, 06 Nov 1994 08:49:37 GMT`.
 */
[[nodiscard]] std::string format_http_date(std::chrono::sys_time<std::chrono::milliseconds> time);

/**
 * @brief Reads an HTTP date in the form `format_http_date` writes, which browsers send back.
 * @param text The date.
 * @return The time, or nullopt for anything else.
 */
[[nodiscard]] std::optional<std::chrono::sys_seconds> parse_http_date(std::string_view text);

/**
 * @brief Whether the client's cached copy of a file is fresh, so a 304 answers: `If-None-Match`
 * names the file's ETag (or is `*`) and `If-Modified-Since` isn't before it changed, whichever
 * of them is sent, unless `Cache-Control` says `no-cache`.
 * @param request The request.
 * @param file The file's validators.
 * @return True when the copy is fresh.
 */
[[nodiscard]] bool fresh(const Request& request, const Validators& file);

/**
 * @brief Whether a `Range` may be answered with a part, as `send` decides: no `If-Range` is sent,
 * or it names the file as it is now, by an ETag it contains or a date no earlier than the
 * file's.
 * @param request The request.
 * @param file The file's validators.
 * @return True when a part may be sent; false to send the whole file.
 */
[[nodiscard]] bool range_fresh(const Request& request, const Validators& file);

}  // namespace lancade::http
