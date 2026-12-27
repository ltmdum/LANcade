#include "http/listener.hpp"

#include <algorithm>
#include <array>
#include <asio/error.hpp>
#include <asio/post.hpp>
#include <asio/socket_base.hpp>
#include <asio/steady_timer.hpp>
#include <cstddef>
#include <functional>
#include <memory>
#include <optional>
#include <string>
#include <system_error>
#include <utility>

#include "http/connection.hpp"

namespace lancade::http {
namespace {

/**
 * @brief Whether a failed accept means the listening socket itself is gone, rather than one
 * connection or a resource running short for a while (EMFILE, ENFILE, ENOBUFS, ENOMEM, or a
 * network error Linux passes on from the connection, which accept(2) says to retry).
 * @param error Why the accept failed.
 * @return True for a socket that is closed or no longer listens: EBADF, ENOTSOCK or EOPNOTSUPP,
 * EINVAL (Linux after a shutdown, lwIP once its connection closed) and ENOTCONN (iOS, once it
 * reclaims the socket of an app in the background).
 */
bool listening_socket_gone(std::error_code error) {
  return error == asio::error::bad_descriptor || error == asio::error::not_socket ||
         error == asio::error::operation_not_supported || error == asio::error::invalid_argument ||
         error == asio::error::not_connected;
}

}  // namespace

/// One accepted socket, driven through a Connection: it reads while the connection wants input,
/// writes what it takes from it, and ticks it at its deadline.
class SocketConnection : public std::enable_shared_from_this<SocketConnection> {
 public:
  /**
   * @brief Wraps an accepted socket.
   * @param socket The socket.
   * @param router The routes it answers with.
   * @param device The address of the device at the other end.
   * @param closed Called once with this when the socket closes, unless stopped first.
   */
  SocketConnection(asio::ip::tcp::socket socket, const Router& router, std::string device,
                   std::function<void(const SocketConnection*)> closed)
      : socket_(std::move(socket)),
        timer_(socket_.get_executor()),
        connection_(router, std::move(device), SteadyClock::now()),
        closed_(std::move(closed)) {}

  /// Starts reading. A stream's wake steps later, from the event loop, never inside its call.
  void start() {
    connection_.on_wake([weak = weak_from_this(), executor = socket_.get_executor()] {
      asio::post(executor, [weak] {
        if (const auto self = weak.lock()) {
          self->step();
        }
      });
    });
    step();
  }

  /// Closes the socket now, without calling back.
  void stop() noexcept {
    closed_ = nullptr;
    shut();
  }

 private:
  /// After anything happens: writes what is ready, reads if wanted, closes once done or stalled,
  /// and sets the timer.
  void step() {
    if (!socket_.is_open()) {
      return;
    }
    DriverStep next =
        next_step(connection_, writing_ || !out_.empty(), reading_, SteadyClock::now());
    if (next.close) {
      close();
      return;
    }
    if (!next.write.empty()) {
      out_ = std::move(next.write);
    }
    if (!writing_ && !out_.empty()) {
      write();
    }
    if (next.read) {
      read();
    }
    wait();
  }

  /// Reads what the client sends next.
  void read() {
    reading_ = true;
    socket_.async_read_some(asio::buffer(buffer_), [self = shared_from_this()](
                                                       std::error_code error, std::size_t length) {
      self->reading_ = false;
      if (error) {
        // The end, or a reset: the client left.
        self->close();
        return;
      }
      self->connection_.receive({self->buffer_.data(), length}, SteadyClock::now());
      self->step();
    });
  }

  /// Writes what is left of the output taken.
  void write() {
    writing_ = true;
    socket_.async_write_some(
        asio::buffer(out_), [self = shared_from_this()](std::error_code error, std::size_t length) {
          self->writing_ = false;
          if (error) {
            self->close();
            return;
          }
          self->out_.erase(0, length);
          self->step();
        });
  }

  /// Ticks the connection at its deadline. A wait left over from an earlier deadline only
  /// ticks early, which does nothing, and doesn't keep the connection alive.
  void wait() {
    const auto deadline = connection_.deadline();
    if (!deadline || deadline == waiting_for_) {
      return;
    }
    waiting_for_ = deadline;
    timer_.expires_at(*deadline);
    timer_.async_wait([weak = weak_from_this()](std::error_code error) {
      const auto self = weak.lock();
      if (!error && self) {
        self->waiting_for_.reset();
        self->connection_.tick(SteadyClock::now());
        self->step();
      }
    });
  }

  /// Closes the socket, and calls back.
  void close() {
    shut();
    if (closed_) {
      std::exchange(closed_, nullptr)(this);
    }
  }

  /// Closes the socket; the timer's wait ends when this is destroyed.
  void shut() noexcept {
    std::error_code ignored;
    socket_.shutdown(asio::socket_base::shutdown_both, ignored);
    socket_.close(ignored);
  }

  asio::ip::tcp::socket socket_;
  asio::steady_timer timer_;
  Connection connection_;
  std::function<void(const SocketConnection*)> closed_;
  std::array<char, 4096> buffer_{};
  std::string out_;
  std::optional<TimePoint> waiting_for_;
  bool reading_ = false;
  bool writing_ = false;
};

Listener::Listener(asio::io_context& io, const Router& router,
                   const asio::ip::tcp::endpoint& endpoint, ConnectionCaps caps)
    : acceptor_(io), router_(router), caps_(caps) {
  acceptor_.open(endpoint.protocol());
#ifndef _WIN32
  // On Windows this would let a second server share the port.
  acceptor_.set_option(asio::socket_base::reuse_address(true));
#endif
  acceptor_.bind(endpoint);
  acceptor_.listen();
}

Listener::~Listener() { stop(); }

void Listener::start(ListenerCallbacks callbacks) {
  callbacks_ = std::move(callbacks);
  accept();
}

asio::ip::tcp::endpoint Listener::endpoint() const { return acceptor_.local_endpoint(); }

void Listener::stop() noexcept {
  stopped_ = true;
  std::error_code ignored;
  acceptor_.close(ignored);
  retry_.reset();
  for (const auto& socket : std::exchange(sockets_, {})) {
    socket->stop();
  }
  per_device_.clear();
}

void Listener::accept() {
  if (accepting_ || stopped_ || sockets_.size() >= caps_.total) {
    return;
  }
  accepting_ = true;
  acceptor_.async_accept([this](std::error_code error, asio::ip::tcp::socket socket) {
    // Aborted means the listener closed, and may be gone: touch nothing.
    if (error == asio::error::operation_aborted) {
      return;
    }
    accepting_ = false;
    if (error) {
      accept_failed(error);
      return;
    }
    admit(std::move(socket));
    accept();
  });
}

void Listener::accept_failed(std::error_code error) {
  if (listening_socket_gone(error)) {
    stop();
    if (callbacks_.failed) {
      callbacks_.failed(error);
    }
    return;
  }
  if (callbacks_.retrying) {
    callbacks_.retrying(error);
  }
  accepting_ = true;
  retry_.emplace(acceptor_.get_executor(), kAcceptRetryDelay);
  retry_->async_wait([this](std::error_code cancelled) {
    // Aborted means the listener stopped, and may be gone: touch nothing.
    if (cancelled) {
      return;
    }
    accepting_ = false;
    accept();
  });
}

void send_at_once(asio::ip::tcp::socket& socket) {
  // A socket that has already closed has no option to set, and closes on its own.
  std::error_code ignored;
  socket.set_option(asio::ip::tcp::no_delay(true), ignored);
}

void Listener::admit(asio::ip::tcp::socket socket) {
  std::error_code error;
  const auto remote = socket.remote_endpoint(error);
  if (error) {
    return;
  }
  const std::string device = remote.address().to_string();
  const auto open = per_device_.find(device);
  if (open != per_device_.end() && open->second >= caps_.per_device) {
    return;
  }
  ++per_device_[device];
  send_at_once(socket);
  auto served = std::make_shared<SocketConnection>(
      std::move(socket), router_, device,
      [this, device](const SocketConnection* closed) { release(closed, device); });
  sockets_.push_back(served);
  served->start();
}

void Listener::release(const SocketConnection* socket, const std::string& device) {
  std::erase_if(sockets_, [socket](const auto& open) { return open.get() == socket; });
  if (--per_device_[device] == 0) {
    per_device_.erase(device);
  }
  accept();
}

}  // namespace lancade::http
