#include "http/connection.hpp"

#include <llhttp.h>

#include <algorithm>
#include <array>
#include <cstddef>
#include <cstdint>
#include <format>
#include <functional>
#include <iterator>
#include <memory>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <string_view>
#include <utility>

namespace lancade::http {
namespace {

/// The reason phrase written after each status code the server sends.
constexpr std::array<std::pair<int, std::string_view>, 19> kReasons{{
    {200, "OK"},
    {204, "No Content"},
    {206, "Partial Content"},
    {302, "Found"},
    {304, "Not Modified"},
    {400, "Bad Request"},
    {401, "Unauthorized"},
    {403, "Forbidden"},
    {404, "Not Found"},
    {408, "Request Timeout"},
    {409, "Conflict"},
    {410, "Gone"},
    {413, "Payload Too Large"},
    {415, "Unsupported Media Type"},
    {416, "Range Not Satisfiable"},
    {429, "Too Many Requests"},
    {431, "Request Header Fields Too Large"},
    {500, "Internal Server Error"},
    {503, "Service Unavailable"},
}};

/**
 * @brief The reason phrase written after a status code.
 * @param status The status code.
 * @return Its phrase, or empty for a code the server never sends.
 */
std::string_view reason(int status) {
  const auto* found = std::ranges::find(kReasons, status, &std::pair<int, std::string_view>::first);
  return found == kReasons.end() ? std::string_view() : found->second;
}

/**
 * @brief Whether a response with this status carries a body, and so its length.
 * @param status The status code.
 * @return False for 1xx, 204 and 304.
 */
bool has_body(int status) { return status >= 200 && status != 204 && status != 304; }

/**
 * @brief A response with no headers or body, for a request that can't be answered, as Node
 * writes one before it closes the connection: without the router's default headers.
 * @param status The status code: 400, 408 or 431.
 * @return The response's bytes.
 */
std::string bare(int status) {
  return std::format("HTTP/1.1 {} {}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n", status,
                     reason(status));
}

/// How a request's body is read, decided once its head is in.
enum class BodyMode : std::uint8_t {
  /// Read and thrown away: there is none, or it isn't JSON.
  discard,
  /// Kept, up to the limit, and parsed.
  json,
  /// JSON in a content encoding, refused with 415 without being kept.
  encoded,
};

/**
 * @brief How to read a request's body, as Express's JSON parser decides: only a body typed
 * `application/json`, with any parameters, is JSON, and an encoded one is refused.
 * @param request The request, with its headers.
 * @return The mode.
 */
BodyMode read_mode(const Request& request) {
  const bool has_body =
      !request.header("Content-Length").empty() || !request.header("Transfer-Encoding").empty();
  std::string_view type = request.header("Content-Type");
  type = type.substr(0, type.find(';'));
  type = type.substr(0, type.find_last_not_of(" \t") + 1);
  if (!has_body || !same_name(type, "application/json")) {
    return BodyMode::discard;
  }
  const std::string_view encoding = request.header("Content-Encoding");
  return encoding.empty() || same_name(encoding, "identity") ? BodyMode::json : BodyMode::encoded;
}

/**
 * @brief The first moment a time limit is passed: a limit's own value is still within it.
 * @param since When the limit started.
 * @param limit The limit.
 * @return One clock step after the limit.
 */
TimePoint past(TimePoint since, Clock::duration limit) {
  return since + limit + Clock::duration{1};
}

}  // namespace

/// Everything a connection keeps between calls, and the work behind its public calls.
class Connection::State {
 public:
  /**
   * @brief Starts a connection's state, with its parser ready for the first request.
   * @param router The routes it answers with.
   * @param client_ip The client's address.
   * @param now When it opened.
   */
  State(const Router& router, std::string client_ip, TimePoint now);

  /// Stops a streamed body still being sent: the connection is closing.
  ~State();

  State(const State&) = delete;
  State& operator=(const State&) = delete;
  State(State&&) = delete;
  State& operator=(State&&) = delete;

  /// @copydoc Connection::receive
  void receive(std::string_view bytes, TimePoint now);

  /// @copydoc Connection::take_output
  [[nodiscard]] std::string take_output(TimePoint now);

  /// @copydoc Connection::tick
  void tick(TimePoint now);

  /**
   * @brief When `tick` must next be called: the running time limit, or the streamed body's
   * deadline, whichever is earlier.
   * @return The moment, or nullopt when neither runs.
   */
  [[nodiscard]] std::optional<TimePoint> deadline() const;

  /**
   * @brief Whether parsing waits: a response is unsent, or the connection is closing.
   * @return True while it waits.
   */
  [[nodiscard]] bool busy() const;

  /// @copydoc Connection::wants_input
  [[nodiscard]] bool wants_input() const;

  /// @copydoc Connection::closing
  [[nodiscard]] bool closing() const;

  /// @copydoc Connection::stalled
  [[nodiscard]] bool stalled() const;

  /// @copydoc Connection::on_wake
  void on_wake(std::function<void()> wake);

 private:
  /// Parses input waiting to be parsed, answering each request it completes, until it runs
  /// out or a response is unsent.
  void parse();

  /// Answers the request just parsed.
  void answer();

  /**
   * @brief Reads the body of the request just parsed, and picks its response.
   * @return A refusal of a body that can't be read, or the router's answer.
   */
  [[nodiscard]] Response respond();

  /// Answers a request that can't be parsed or broke a head limit, then closes.
  void fail();

  /**
   * @brief Counts bytes of the head as Node does: the target, and header names and values.
   * @param length How many bytes llhttp passed.
   * @return 0, or -1 to stop the parser once the head reaches its limit.
   */
  int count(std::size_t length);

  /**
   * @brief Writes a response to the output: all of it, or its head when its body is streamed.
   * @param response The response.
   */
  void write(const Response& response);

  /// Writes the streamed body's next piece to the output, and its end once it ends.
  void pull();

  /// Notes when the connection starts waiting for its next request, for the idle limit.
  void settle();

  /**
   * @brief When the running time limit is passed.
   * @return The moment, or nullopt when none runs.
   */
  [[nodiscard]] std::optional<TimePoint> limit() const;

  /**
   * @brief The callbacks that build a request as llhttp parses it.
   * @return The settings, built once.
   */
  static const llhttp_settings_t& settings();

  /**
   * @brief The state behind a parser.
   * @param parser The parser.
   * @return Its connection's state.
   */
  static State& of(llhttp_t* parser);

  const Router* router_;
  std::string client_ip_;
  llhttp_t parser_{};
  TimePoint now_;

  /// The request being parsed, its header line being parsed, its JSON body kept so far, and
  /// when it started.
  Request request_;
  std::string field_;
  std::string value_;
  std::string body_;
  std::optional<TimePoint> request_start_;
  /// The head's bytes counted so far.
  std::size_t head_bytes_ = 0;
  /// Since when the connection waits for its next request.
  TimePoint idle_since_;

  /// Input not parsed yet, and output not taken yet.
  std::string pending_;
  std::string out_;
  /// The streamed body being sent.
  std::shared_ptr<BodySource> source_;
  /// What the streamed body calls when it has new work while the driver waits.
  std::function<void()> wake_;

  BodyMode body_mode_ = BodyMode::discard;
  bool keep_alive_ = true;
  bool body_too_large_ = false;
  bool head_too_large_ = false;
  bool headers_done_ = false;
  bool idle_ = true;
  /// The streamed body's bytes not sent yet, when its length was sent.
  std::optional<std::uint64_t> body_left_;
  /// When the output being written was taken.
  TimePoint in_flight_since_;

  /// Whether output taken is still being written, and whether it waited too long.
  bool in_flight_ = false;
  bool stalled_ = false;
  bool closing_ = false;
  /// Whether the streamed body is sent in chunks.
  bool chunked_ = false;
};

Connection::State::State(const Router& router, std::string client_ip, TimePoint now)
    : router_(&router), client_ip_(std::move(client_ip)), now_(now), idle_since_(now) {
  llhttp_init(&parser_, HTTP_REQUEST, &settings());
  parser_.data = this;
}

Connection::State::~State() {
  if (source_) {
    source_->stop();
  }
}

Connection::State& Connection::State::of(llhttp_t* parser) {
  return *static_cast<State*>(parser->data);
}

const llhttp_settings_t& Connection::State::settings() {
  static const llhttp_settings_t settings = [] {
    llhttp_settings_t built{};
    llhttp_settings_init(&built);
    built.on_message_begin = [](llhttp_t* parser) {
      State& state = of(parser);
      state.request_ = Request{};
      state.request_.client_ip_ = state.client_ip_;
      state.request_start_ = state.now_;
      state.head_bytes_ = 0;
      state.headers_done_ = false;
      state.body_too_large_ = false;
      return 0;
    };
    built.on_url = [](llhttp_t* parser, const char* at, std::size_t length) {
      of(parser).request_.target_.append(at, length);
      return of(parser).count(length);
    };
    built.on_header_field = [](llhttp_t* parser, const char* at, std::size_t length) {
      of(parser).field_.append(at, length);
      return of(parser).count(length);
    };
    built.on_header_value = [](llhttp_t* parser, const char* at, std::size_t length) {
      of(parser).value_.append(at, length);
      return of(parser).count(length);
    };
    built.on_header_value_complete = [](llhttp_t* parser) {
      State& state = of(parser);
      if (state.request_.headers_.size() == kHeaderCountLimit) {
        state.head_too_large_ = true;
        return -1;
      }
      // Node keeps a value without its trailing whitespace.
      std::string value = std::exchange(state.value_, {});
      value.erase(value.find_last_not_of(" \t") + 1);
      state.request_.headers_.emplace_back(std::exchange(state.field_, {}), std::move(value));
      return 0;
    };
    built.on_headers_complete = [](llhttp_t* parser) {
      State& state = of(parser);
      state.request_.method_ = llhttp_method_name(static_cast<llhttp_method_t>(parser->method));
      // Trailers after a chunked body count from zero, as Node counts them.
      state.head_bytes_ = 0;
      state.headers_done_ = true;
      state.body_mode_ = read_mode(state.request_);
      // Nothing here takes over a connection, so an upgrade is refused as a bad request.
      return parser->upgrade != 0 ? -1 : 0;
    };
    built.on_body = [](llhttp_t* parser, const char* at, std::size_t length) {
      State& state = of(parser);
      if (state.body_mode_ != BodyMode::json || state.body_too_large_) {
        return 0;
      }
      state.body_too_large_ = state.body_.size() + length > kJsonBodyLimit;
      if (!state.body_too_large_) {
        state.body_.append(at, length);
      }
      return 0;
    };
    // Pause after each request, so it is answered outside the parser.
    built.on_message_complete = [](llhttp_t* parser) {
      of(parser).keep_alive_ = llhttp_should_keep_alive(parser) != 0;
      return static_cast<int>(HPE_PAUSED);
    };
    return built;
  }();
  return settings;
}

void Connection::State::receive(std::string_view bytes, TimePoint now) {
  now_ = now;
  if (closing_) {
    return;
  }
  pending_.append(bytes);
  parse();
  settle();
}

std::string Connection::State::take_output(TimePoint now) {
  now_ = now;
  in_flight_ = false;
  if (out_.empty() && source_) {
    pull();
  }
  parse();
  std::string written = std::exchange(out_, {});
  in_flight_ = !written.empty();
  in_flight_since_ = now;
  settle();
  return written;
}

void Connection::State::tick(TimePoint now) {
  now_ = now;
  if (source_) {
    source_->tick(now);
  }
  if (const auto due = limit(); due && now >= *due) {
    // A write that stalled is given up; a request half in gets 408; a connection waiting for
    // one just closes.
    if (in_flight_) {
      stalled_ = true;
      if (source_) {
        std::exchange(source_, nullptr)->stop();
      }
    } else if (request_start_) {
      request_start_.reset();
      out_ += bare(408);
    }
    closing_ = true;
  }
  settle();
}

void Connection::State::parse() {
  while (!pending_.empty() && !busy()) {
    const llhttp_errno_t error = llhttp_execute(&parser_, pending_.data(), pending_.size());
    const auto used = error == HPE_OK
                          ? pending_.size()
                          : static_cast<std::size_t>(std::distance(std::as_const(pending_).data(),
                                                                   llhttp_get_error_pos(&parser_)));
    pending_.erase(0, used);
    if (error == HPE_PAUSED) {
      llhttp_resume(&parser_);
      answer();
    } else if (error != HPE_OK) {
      fail();
    }
  }
}

void Connection::State::answer() {
  request_start_.reset();
  write(respond());
  request_ = Request{};
}

Response Connection::State::respond() {
  const std::string json = std::exchange(body_, {});
  switch (body_mode_) {
    case BodyMode::encoded:
      return router_->refuse(415, "unsupported_encoding");
    case BodyMode::json: {
      if (body_too_large_) {
        return router_->refuse(413, "body_too_large");
      }
      if (json.empty()) {
        break;
      }
      auto parsed = nlohmann::ordered_json::parse(json, nullptr, false);
      if (!parsed.is_object() && !parsed.is_array()) {
        return router_->refuse(400, "invalid_json");
      }
      request_.body_ = std::move(parsed);
      break;
    }
    case BodyMode::discard:
      break;
  }
  return router_->answer(request_);
}

void Connection::State::fail() {
  request_start_.reset();
  out_ += bare(head_too_large_ ? 431 : 400);
  closing_ = true;
}

int Connection::State::count(std::size_t length) {
  head_bytes_ += length;
  head_too_large_ = head_bytes_ >= kHeadLimit;
  return head_too_large_ ? -1 : 0;
}

void Connection::State::write(const Response& response) {
  const int status = response.status();
  const std::shared_ptr<BodySource>& streamed = response.source();
  out_ += std::format("HTTP/1.1 {} {}\r\n", status, reason(status));
  for (const auto& [name, value] : response.headers()) {
    out_ += std::format("{}: {}\r\n", name, value);
  }
  if (has_body(status)) {
    const auto length = streamed ? streamed->length() : response.body().size();
    out_ +=
        length ? std::format("Content-Length: {}\r\n", *length) : "Transfer-Encoding: chunked\r\n";
  }
  out_ += keep_alive_ ? "Connection: keep-alive\r\n\r\n" : "Connection: close\r\n\r\n";
  const bool send_body = has_body(status) && request_.method() != "HEAD";
  if (streamed && send_body) {
    source_ = streamed;
    body_left_ = streamed->length();
    chunked_ = !body_left_;
    source_->start(now_, [this] {
      if (wake_) {
        wake_();
      }
    });
    return;
  }
  if (streamed) {
    streamed->stop();
  } else if (send_body) {
    out_ += response.body();
  }
  closing_ = !keep_alive_;
}

void Connection::State::pull() {
  std::string piece;
  const bool more = source_->pull(piece);
  if (body_left_) {
    *body_left_ -= std::min<std::uint64_t>(*body_left_, piece.size());
  }
  if (chunked_ && !piece.empty()) {
    out_ += std::format("{:x}\r\n", piece.size());
    out_ += piece;
    out_ += "\r\n";
  } else {
    out_ += piece;
  }
  if (!more) {
    out_ += chunked_ ? "0\r\n\r\n" : "";
    source_.reset();
    // A body that ended short of its length leaves the client waiting for the rest: close.
    closing_ = !keep_alive_ || body_left_.value_or(0) > 0;
  }
}

bool Connection::State::busy() const {
  return closing_ || in_flight_ || !out_.empty() || source_ != nullptr;
}

bool Connection::State::wants_input() const {
  // While a body streams, read until input arrives, so a client that leaves is heard.
  return !busy() || (source_ && !closing_ && pending_.empty());
}

bool Connection::State::closing() const { return closing_; }

bool Connection::State::stalled() const { return stalled_; }

void Connection::State::on_wake(std::function<void()> wake) { wake_ = std::move(wake); }

std::optional<TimePoint> Connection::State::deadline() const {
  const auto own = limit();
  const auto body = source_ ? source_->deadline() : std::nullopt;
  if (!own || !body) {
    return own ? own : body;
  }
  return std::min(*own, *body);
}

std::optional<TimePoint> Connection::State::limit() const {
  // Even the last write before a close may stall.
  if (in_flight_ && !stalled_) {
    return past(in_flight_since_, kStallLimit);
  }
  if (closing_) {
    return std::nullopt;
  }
  if (request_start_) {
    return past(*request_start_, headers_done_ ? kRequestTimeLimit : kHeadTimeLimit);
  }
  return idle_ ? std::optional(past(idle_since_, kIdleLimit)) : std::nullopt;
}

void Connection::State::settle() {
  const bool waiting = !busy() && !request_start_;
  if (waiting && !idle_) {
    idle_since_ = now_;
  }
  idle_ = waiting;
}

Connection::Connection(const Router& router, std::string client_ip, TimePoint now)
    : state_(std::make_unique<State>(router, std::move(client_ip), now)) {}

Connection::~Connection() = default;

void Connection::receive(std::string_view bytes, TimePoint now) { state_->receive(bytes, now); }

std::string Connection::take_output(TimePoint now) { return state_->take_output(now); }

void Connection::tick(TimePoint now) { state_->tick(now); }

std::optional<TimePoint> Connection::deadline() const { return state_->deadline(); }

bool Connection::wants_input() const { return state_->wants_input(); }

bool Connection::closing() const { return state_->closing(); }

bool Connection::stalled() const { return state_->stalled(); }

void Connection::on_wake(std::function<void()> wake) { state_->on_wake(std::move(wake)); }

}  // namespace lancade::http
