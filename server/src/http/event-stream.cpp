#include "http/event-stream.hpp"

#include <cstddef>
#include <cstdint>
#include <functional>
#include <initializer_list>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <utility>

#include "http/limits.hpp"
#include "http/response.hpp"

namespace lancade::http {

/// What a stream's handles and its body share: the events not yet sent, and whether it ended.
class EventStream::Shared {
 public:
  /**
   * @brief Queues an event, unless the stream is inert. When it would take the backlog past its
   * limit, it replaces the events still unsent: each event supersedes the ones before it. An
   * event over the limit on its own ends the stream instead.
   * @param pieces The event's bytes, in pieces.
   */
  void queue_event(std::initializer_list<std::string_view> pieces) {
    if (inert_) {
      return;
    }
    if (!fits(pieces)) {
      backlog_.clear();
      if (!fits(pieces)) {
        end();
        return;
      }
    }
    append(pieces);
  }

  /// Queues a heartbeat comment, unless its backlog is full. Only an open stream's body sends one.
  void queue_heartbeat() {
    constexpr std::string_view kHeartbeat = ":heartbeat\n\n";
    if (fits({kHeartbeat})) {
      append({kHeartbeat});
    }
  }

  /// Makes the stream inert, its body ending once its backlog is sent, and wakes the
  /// connection: its `on_close` is due at once.
  void end() {
    if (!inert_) {
      inert_ = true;
      wake();
    }
  }

  /**
   * @brief Appends the backlog, and ends the stream once it is inert.
   * @param out Where to append it.
   * @return True while more may follow; false once the body has ended.
   */
  bool take(std::string& out) {
    waiting_ = backlog_.empty();
    out += std::exchange(backlog_, {});
    if (inert_) {
      finish();
    }
    return !inert_;
  }

  /// Ends the stream at once, dropping its backlog: no connection will send it.
  void drop() noexcept {
    backlog_ = {};
    finish();
  }

  /// Ends the stream for its handles, calling `on_close` the first time.
  void finish() noexcept {
    inert_ = true;
    closed_ = true;
    wake_ = nullptr;
    if (auto callback = std::exchange(on_close_, nullptr)) {
      callback();
    }
  }

  /**
   * @brief Sets what tells the connection there is new work.
   * @param wake What to call.
   */
  void on_wake(std::function<void()> wake) { wake_ = std::move(wake); }

  /// @copydoc EventStream::on_close
  void on_close(std::function<void()> callback) { on_close_ = std::move(callback); }

  /**
   * @brief Whether it takes no more events.
   * @return True once closed or ended.
   */
  [[nodiscard]] bool inert() const { return inert_; }

  /**
   * @brief Whether `on_close` has been called.
   * @return True once it has.
   */
  [[nodiscard]] bool closed() const { return closed_; }

 private:
  /**
   * @brief Whether bytes fit in the backlog.
   * @param pieces The bytes, in pieces.
   * @return True if the backlog stays within its limit with them.
   */
  [[nodiscard]] bool fits(std::initializer_list<std::string_view> pieces) const {
    std::size_t size = backlog_.size();
    for (const std::string_view piece : pieces) {
      size += piece.size();
    }
    return size <= kEventBacklogLimit;
  }

  /**
   * @brief Adds bytes to the backlog, waking the connection if it waits for them.
   * @param pieces The bytes, in pieces.
   */
  void append(std::initializer_list<std::string_view> pieces) {
    for (const std::string_view piece : pieces) {
      backlog_ += piece;
    }
    if (std::exchange(waiting_, false)) {
      wake();
    }
  }

  /// Tells the connection there is new work, once its body has started.
  void wake() const {
    if (wake_) {
      wake_();
    }
  }

  /// Bytes queued and not yet pulled.
  std::string backlog_;
  std::function<void()> on_close_;
  std::function<void()> wake_;
  /// Whether the last pull found nothing, so the connection waits for a wake.
  bool waiting_ = false;
  bool inert_ = false;
  bool closed_ = false;
};

/// The body of an event stream: whatever its handles queue, pulled as the connection writes,
/// and a heartbeat every 30 s.
class EventStream::Body final : public BodySource {
 public:
  /**
   * @brief The body of a stream.
   * @param shared The stream.
   */
  explicit Body(std::shared_ptr<Shared> shared) : shared_(std::move(shared)) {}

  /// Ends the stream, if its response was never sent.
  ~Body() override { shared_->finish(); }

  Body(const Body&) = delete;
  Body& operator=(const Body&) = delete;
  Body(Body&&) = delete;
  Body& operator=(Body&&) = delete;

  [[nodiscard]] std::optional<std::uint64_t> length() const override { return std::nullopt; }

  bool pull(std::string& out) override {
    if (!std::exchange(opened_, true)) {
      out += '\n';
    }
    return shared_->take(out);
  }

  void stop() noexcept override { shared_->drop(); }

  void start(TimePoint now, const std::function<void()>& wake) override {
    shared_->on_wake(wake);
    started_ = now;
    next_heartbeat_ = now + kHeartbeatInterval;
  }

  /// An inert stream's `on_close` is due at once, even while the phone reads nothing.
  [[nodiscard]] std::optional<TimePoint> deadline() const override {
    if (shared_->closed()) {
      return std::nullopt;
    }
    return shared_->inert() ? started_ : next_heartbeat_;
  }

  void tick(TimePoint now) override {
    if (!shared_->inert() && now >= next_heartbeat_) {
      shared_->queue_heartbeat();
      while (next_heartbeat_ <= now) {
        next_heartbeat_ += kHeartbeatInterval;
      }
    }
    if (shared_->inert()) {
      shared_->finish();
    }
  }

 private:
  std::shared_ptr<Shared> shared_;
  /// When the body started, and when the next heartbeat is due.
  TimePoint started_;
  TimePoint next_heartbeat_;
  /// Whether the body's opening newline is written.
  bool opened_ = false;
};

EventStream::EventStream() : shared_(std::make_shared<Shared>()) {}

void EventStream::send(std::string_view name, std::string_view data) const {
  shared_->queue_event({"event: ", name, "\ndata: ", data, "\n\n"});
}

void EventStream::close() const { shared_->end(); }

void EventStream::on_close(std::function<void()> callback) const {
  shared_->on_close(std::move(callback));
}

Response Response::event_stream(const EventStream& stream) {
  return Response::streamed(200, std::make_shared<EventStream::Body>(stream.shared_))
      .header("Content-Type", "text/event-stream")
      .header("Cache-Control", "no-store")
      .header("X-Accel-Buffering", "no");
}

}  // namespace lancade::http
