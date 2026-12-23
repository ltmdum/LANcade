// What a handler answers with: a value, so a handler can't forget to answer or answer twice.
#pragma once

#include <cstdint>
#include <functional>
#include <memory>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <string_view>

#include "http/fields.hpp"
#include "http/limits.hpp"

namespace lancade::http {

class EventStream;
class FileSource;
class Request;

/// A body sent a piece at a time after the head, such as a file or an event stream. The
/// connection pulls the next piece only once everything before it is written, so an unread
/// body never piles up in memory, and parses no further request until the body ends.
class BodySource {
 public:
  BodySource() = default;
  BodySource(const BodySource&) = delete;
  BodySource& operator=(const BodySource&) = delete;
  BodySource(BodySource&&) = delete;
  BodySource& operator=(BodySource&&) = delete;
  virtual ~BodySource() = default;

  /**
   * @brief The body's length, sent as `Content-Length`.
   * @return The length, or nullopt to send the body in chunks.
   */
  [[nodiscard]] virtual std::optional<std::uint64_t> length() const = 0;

  /**
   * @brief Appends the body's next bytes. Called each time everything before has been written.
   * @param out Where to append them; nothing appended means none are ready yet.
   * @return True while more may follow; false once the body has ended.
   */
  virtual bool pull(std::string& out) = 0;

  /// The connection won't pull again before the body ended: the request was `HEAD`, or the
  /// connection closed.
  virtual void stop() noexcept {}

  /**
   * @brief Called once the head is queued, before the first pull, unless the request was `HEAD`.
   * @param now The time.
   * @param wake Tells the connection there is new work while it waits: bytes ready after a
   * pull appended none, or an earlier `deadline()`. Never call it once `pull` returned false or
   * `stop()` was called.
   */
  virtual void start([[maybe_unused]] TimePoint now,
                     [[maybe_unused]] const std::function<void()>& wake) {}

  /**
   * @brief When `tick` must next be called.
   * @return The time, or nullopt when nothing is due.
   */
  [[nodiscard]] virtual std::optional<TimePoint> deadline() const { return std::nullopt; }

  /**
   * @brief Lets time pass: called at `deadline()` or later.
   * @param now The time.
   */
  virtual void tick([[maybe_unused]] TimePoint now) {}
};

/**
 * @brief The reason phrase written after a status code, such as `Not Found` after 404.
 * @param status The status code.
 * @return Its phrase.
 * @throws std::invalid_argument For a status the server has no phrase for, so a response with
 * one can't be built and its handler gets 500.
 */
[[nodiscard]] std::string_view reason_phrase(int status);

/// What a handler answers a request with. `next()` passes the request on to the next route.
class Response {
 public:
  /**
   * @brief A JSON answer, as Express's `res.json` sends it.
   * @param status The status code.
   * @param body The body.
   * @return The response, typed `application/json; charset=utf-8`.
   */
  static Response json(int status, const nlohmann::ordered_json& body);

  /**
   * @brief A JSON error, `{"error": <code>}`, as every refusal the server sends.
   * @param status The status code.
   * @param code The error code, such as `not_found`.
   * @return The response, typed as `json` types it.
   */
  static Response error(int status, std::string_view code);

  /**
   * @brief A text answer, as Express's `res.send` sends a string: typed HTML unless a
   * `Content-Type` header is set.
   * @param status The status code.
   * @param body The body.
   * @return The response, typed `text/html; charset=utf-8`.
   */
  static Response text(int status, std::string body);

  /**
   * @brief An answer with no body, such as a 204, untyped as Express's `res.status(...).end()`.
   * @param status The status code.
   * @return The response.
   */
  static Response empty(int status);

  /**
   * @brief A 302 to another page, as Express's `res.redirect` sends it.
   * @param location Where to, already percent-encoded.
   * @return The response, with a short text body.
   */
  static Response redirect(std::string_view location);

  /**
   * @brief An answer whose body is pulled a piece at a time after the head.
   * @param status The status code.
   * @param body The body.
   * @return The response, with no type until one is set.
   */
  static Response streamed(int status, std::shared_ptr<BodySource> body);

  /**
   * @brief A file, as Express's `send` sends it: with its type, ETag and `Last-Modified`, a 304
   * when the client's copy is fresh, a 206 for one byte range (416 when none fits), and
   * `Content-Encoding: gzip` when its stored bytes are gzipped. It is read in 16 KB pieces as
   * the connection writes them.
   * @param request The request, for its method and its conditional and `Range` headers.
   * @param files Where to read it.
   * @param path Its path; its extension picks the type.
   * @return The response, or `next()` when there is no such file.
   */
  static Response file(const Request& request, const FileSource& files, const std::string& path);

  /**
   * @brief A file in a static folder, as Express's `static` sends it, by the path below the
   * folder that `static_file_path` reads.
   * @param request The request.
   * @param files Where to read it.
   * @param folder The folder.
   * @param rest The request's path below the folder's own, not decoded.
   * @return The response, or `next()` when the path is refused or there is no such file.
   */
  static Response static_file(const Request& request, const FileSource& files,
                              std::string_view folder, std::string_view rest);

  /**
   * @brief Opens an event stream, as Node's `GET /api/events` does: a 200 typed
   * `text/event-stream`, not cached or buffered, whose body the stream writes as events are sent.
   * @param stream The stream, answering no other request.
   * @return The response.
   */
  static Response event_stream(const EventStream& stream);

  /**
   * @brief No answer: the router tries the next route, then the fallback.
   * @return The response that passes.
   */
  static Response next();

  /**
   * @brief Sets a header, replacing any of the same name (ignoring case).
   * @param name The header's name.
   * @param value Its value.
   * @return This response.
   * @throws std::invalid_argument When either holds a line break or NUL, which would split the
   * response; the handler then gets 500, as Node refuses such a header.
   */
  Response& header(std::string_view name, std::string_view value) &;

  /// @copydoc header(std::string_view, std::string_view) &
  Response&& header(std::string_view name, std::string_view value) &&;

  /**
   * @brief The status code.
   * @return It; 0 for `next()`, which answers nothing.
   */
  [[nodiscard]] int status() const;

  /**
   * @brief Whether this passes the request on rather than answering it.
   * @return True for `next()`.
   */
  [[nodiscard]] bool is_next() const;

  /**
   * @brief The headers set, in order.
   * @return Them.
   */
  [[nodiscard]] const Fields& headers() const;

  /**
   * @brief The body.
   * @return It.
   */
  [[nodiscard]] const std::string& body() const;

  /**
   * @brief The body pulled after the head, for a streamed response.
   * @return It, or null when the body is `body()`.
   */
  [[nodiscard]] const std::shared_ptr<BodySource>& source() const;

 private:
  /// Whether a response answers the request or passes it on.
  enum class Kind : std::uint8_t { answer, next };

  /**
   * @brief A response with no headers yet.
   * @param kind Whether it answers.
   * @param status The status code; 0 for `next()`.
   * @param body The body.
   * @throws std::invalid_argument For an answer whose status has no reason phrase.
   */
  Response(Kind kind, int status, std::string body);

  Kind kind_;
  int status_;
  Fields headers_;
  std::string body_;
  std::shared_ptr<BodySource> source_;
};

}  // namespace lancade::http
