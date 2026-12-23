// One HTTP connection's logic, with no socket: bytes and time go in, bytes to send and a close
// come out. The Asio listener drives it on real sockets; tests and fuzzers drive it directly.
#pragma once

#include <functional>
#include <memory>
#include <optional>
#include <string>
#include <string_view>

#include "http/limits.hpp"
#include "http/router.hpp"

namespace lancade::http {

/// One HTTP connection's logic: it parses requests, answers them in order through a Router, and
/// keeps the limits. It answers one request at a time: it parses no more input while a
/// response is unsent, so input waits in the socket.
///
/// A driver calls `receive` with bytes read, `take_output` whenever it isn't writing (after
/// each call above and after each write completes), and `tick` at `deadline()`. It reads only
/// while `wants_input()`, and closes the socket once `take_output` returns nothing and
/// `closing()` is true, or at once when `stalled()`, without waiting for the write. `next_step`
/// applies these rules after each event.
class Connection {
 public:
  /**
   * @brief Opens a connection.
   * @param router The routes it answers with. It must outlive the connection.
   * @param client_ip The address of the device at the other end.
   * @param now When it opened.
   */
  Connection(const Router& router, std::string client_ip, TimePoint now);

  /// Closes it, stopping any body still being sent.
  ~Connection();

  Connection(const Connection&) = delete;
  Connection& operator=(const Connection&) = delete;
  Connection(Connection&&) = delete;
  Connection& operator=(Connection&&) = delete;

  /**
   * @brief Takes bytes read from the client.
   * @param bytes The bytes.
   * @param now When they arrived.
   */
  void receive(std::string_view bytes, TimePoint now);

  /**
   * @brief Takes the bytes to write next. Each call also says everything taken before has
   * been written.
   * @param now The time.
   * @return The bytes, or empty when there is nothing to write yet.
   */
  [[nodiscard]] std::string take_output(TimePoint now);

  /**
   * @brief Lets time pass, for the limits.
   * @param now The time.
   */
  void tick(TimePoint now);

  /**
   * @brief When `tick` must next be called.
   * @return The time, or nullopt when no limit is running.
   */
  [[nodiscard]] std::optional<TimePoint> deadline() const;

  /**
   * @brief Sets what to call when a streamed body has new work while the driver waits: bytes
   * to take, or an earlier `deadline()`. It runs inside the stream's own calls, so post the
   * work (`take_output`, then a timer for the deadline) rather than doing it there.
   * @param wake What to call.
   */
  void on_wake(std::function<void()> wake);

  /**
   * @brief Whether to read from the client now.
   * @return False while a response is unsent or the connection is closing, except that while a
   * body streams it reads until input arrives, so a client that leaves is heard.
   */
  [[nodiscard]] bool wants_input() const;

  /**
   * @brief Whether the connection ends once the bytes taken are written.
   * @return True once it will write nothing more.
   */
  [[nodiscard]] bool closing() const;

  /**
   * @brief Whether output taken has waited more than 60 s to be written, as when a phone stops
   * reading: the connection gives up on it and closes.
   * @return True once it has.
   */
  [[nodiscard]] bool stalled() const;

 private:
  class State;
  std::unique_ptr<State> state_;
};

/// What a driver does next, by the rules `Connection` sets out.
struct DriverStep {
  /// Close the socket now: the connection stalled, or it is closing with nothing left to write.
  bool close = false;
  /// Bytes to write next, taken from the connection; empty when there are none, or while
  /// earlier ones are still being written.
  std::string write;
  /// Start reading: the connection wants input and no read is in progress.
  bool read = false;
};

/**
 * @brief What a driver does after anything happens (bytes read, a write done, a tick or a
 * wake): close, take the next output to write, and read, as `Connection`'s rules say.
 * @param connection The connection.
 * @param writing Whether bytes taken earlier are still being written.
 * @param reading Whether a read is in progress.
 * @param now The time.
 * @return What to do.
 */
[[nodiscard]] DriverStep next_step(Connection& connection, bool writing, bool reading,
                                   TimePoint now);

}  // namespace lancade::http
