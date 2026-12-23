// Read the responses a connection writes, as a client would: with llhttp, a piece at a time.
// The Catch2 helpers and the fuzz targets both read responses through it.
#pragma once

#include <llhttp.h>

#include <cstddef>
#include <functional>
#include <limits>
#include <string>
#include <string_view>
#include <vector>

#include "http/fields.hpp"

namespace lancade::http::testing {

/// A response the connection wrote, parsed.
struct Reply {
  /// The status code.
  int status = 0;
  /// The headers, in the order written.
  Fields headers;
  /// The body, without any chunk framing.
  std::string body;
};

/**
 * @brief A response's header, by case-insensitive name.
 * @param reply The response.
 * @param name The header's name.
 * @return Its value, or empty when the response has none.
 */
[[nodiscard]] std::string header(const Reply& reply, std::string_view name);

/// Parses responses from the bytes a connection writes, which may arrive in any pieces.
class ResponseParser {
 public:
  /**
   * @brief Starts before the first response.
   * @param answers_head Asked as each response's head ends: whether it answers a `HEAD`
   * request, so carries no body.
   * @param body_limit How many bytes of each body to keep; the rest are read and dropped.
   */
  explicit ResponseParser(std::function<bool()> answers_head,
                          std::size_t body_limit = std::numeric_limits<std::size_t>::max());

  ResponseParser(const ResponseParser&) = delete;
  ResponseParser& operator=(const ResponseParser&) = delete;
  ResponseParser(ResponseParser&&) = delete;
  ResponseParser& operator=(ResponseParser&&) = delete;
  ~ResponseParser() = default;

  /**
   * @brief Parses the next bytes.
   * @param bytes The bytes.
   * @return False once the bytes so far aren't valid HTTP responses; nothing more is parsed.
   */
  bool parse(std::string_view bytes);

  /**
   * @brief Takes the responses parsed whole since the last call.
   * @return Them, in order.
   */
  [[nodiscard]] std::vector<Reply> take();

  /**
   * @brief The response being parsed: its status and headers once its head is in, and its
   * body so far.
   * @return It.
   */
  [[nodiscard]] const Reply& current() const;

  /**
   * @brief Whether a response has started and not yet ended.
   * @return True in the middle of one.
   */
  [[nodiscard]] bool in_response() const;

 private:
  /**
   * @brief The callbacks that collect each response's status, headers and body.
   * @return The settings, built once.
   */
  static const llhttp_settings_t& settings();

  /**
   * @brief The parser behind an llhttp parser.
   * @param parser The llhttp parser.
   * @return It.
   */
  static ResponseParser& of(llhttp_t* parser);

  std::function<bool()> answers_head_;
  std::size_t body_limit_;
  llhttp_t parser_{};
  bool failed_ = false;
  bool in_response_ = false;
  std::vector<Reply> done_;
  Reply current_;
  std::string field_;
  std::string value_;
};

}  // namespace lancade::http::testing
