// Drive the HTTP layer's connection logic the way a socket would, on fake time: bytes in, the
// bytes it writes back out. Every HTTP test goes through this seam.
#pragma once

#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "http/connection.hpp"
#include "http/fields.hpp"
#include "http/limits.hpp"
#include "http/router.hpp"

namespace lancade::http::testing {

/// The address a FakeClient connects from unless a test names another.
inline constexpr std::string_view kClientIp = "192.168.1.20";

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

/// One client on one Connection, on fake time that moves only when the test says.
class FakeClient {
 public:
  /**
   * @brief Opens a connection at fake time zero.
   * @param router The routes it answers with.
   * @param ip The client's address.
   */
  explicit FakeClient(const Router& router, std::string ip = std::string(kClientIp));

  /**
   * @brief Sends bytes now, then takes everything the connection writes until it waits.
   * @param bytes Requests, or parts of one.
   * @return The bytes written back.
   */
  std::string send(std::string_view bytes);

  /**
   * @brief Moves fake time on, then takes everything the connection writes.
   * @param duration How long to wait.
   * @return The bytes written back.
   */
  std::string wait(Clock::duration duration);

  /**
   * @brief Whether the connection is closing with nothing left to write.
   * @return True once a socket would be closed.
   */
  [[nodiscard]] bool closed() const;

  /**
   * @brief The fake time now.
   * @return It.
   */
  [[nodiscard]] TimePoint now() const;

  /**
   * @brief The connection under test.
   * @return It.
   */
  Connection& connection();

  /**
   * @brief Takes output until there is none, as a socket that writes everything at once would,
   * such as after the connection's `on_wake`.
   * @return The bytes written.
   */
  std::string drain();

 private:
  TimePoint now_;
  Connection connection_;
};

/**
 * @brief Writes a request: its line, `Host: lancade`, the headers given and, with a body, its
 * `Content-Length` and the body.
 * @param line The request line, e.g. `GET /health HTTP/1.1`.
 * @param headers Header lines, e.g. `Content-Type: application/json`.
 * @param body The body, if any.
 * @return The request's bytes.
 */
std::string raw_request(std::string_view line, const std::vector<std::string>& headers = {},
                        std::optional<std::string_view> body = std::nullopt);

/**
 * @brief Parses every whole response in some bytes.
 * @param bytes The bytes a connection wrote.
 * @param head Whether they answer `HEAD` requests, so carry no bodies.
 * @return The responses, in order.
 */
std::vector<Reply> replies(std::string_view bytes, bool head = false);

/**
 * @brief Parses the one response in some bytes; fails the test unless there is exactly one.
 * @param bytes The bytes a connection wrote.
 * @param head Whether it answers a `HEAD` request.
 * @return The response.
 */
Reply reply(std::string_view bytes, bool head = false);

}  // namespace lancade::http::testing
