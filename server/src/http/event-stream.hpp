// An event stream the server keeps open and writes to later, as `GET /api/events` is.
#pragma once

#include <functional>
#include <memory>
#include <string_view>

namespace lancade::http {

class Response;

/// A handle on one event stream: its copies share it. A handler makes one, answers with
/// `Response::event_stream(stream)`, and keeps a copy to send events with. The body opens with a
/// newline, carries each event sent, and a `:heartbeat` comment every 30 s, until the stream
/// ends: closed here, by an event over 64 KB, or the phone left. Then the handle goes inert.
class EventStream {
 public:
  /// A new stream, not yet answering a request.
  EventStream();

  /**
   * @brief Queues an event: `event: <name>`, `data: <data>` and a blank line. Does nothing once
   * the stream has ended. Replaces the events still unsent when they would pass 64 KB: each
   * event supersedes the ones before it, so a phone that reads slowly gets the newest. An event
   * over 64 KB on its own ends the stream instead.
   * @param name The event's name, one line.
   * @param data Its data, one line, such as JSON as `dump()` writes it.
   */
  void send(std::string_view name, std::string_view data) const;

  /// Ends the stream once the events queued are sent. Does nothing once it has ended.
  void close() const;

  /**
   * @brief Sets what to call when the stream ends, whatever ends it. It is called once, by the
   * HTTP layer, never inside `send` or `close`: soon after them, or when the phone leaves. Set
   * it before answering with the stream.
   * @param callback What to call. It must not throw.
   */
  void on_close(std::function<void()> callback) const;

 private:
  friend class Response;

  class Shared;
  class Body;
  std::shared_ptr<Shared> shared_;
};

}  // namespace lancade::http
