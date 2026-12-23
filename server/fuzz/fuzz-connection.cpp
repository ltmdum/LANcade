// fuzz_connection: raw bytes, split where the input says, go into one connection to a fixed
// router (a JSON route, a `:param` route, a folder of plain and gzipped files, an event stream
// and the fallback), driven as the socket adapter drives it, with time passing and a client that
// may stop reading. Every response parses as HTTP, the connection closes only between them, each
// event stream closes once, and the memory the connection holds stays within the limits.
//
// The input is the bytes the client sends. 0xFF starts a command instead:
//   FF FF      a 0xFF byte          FF 'p'   the client stops reading
//   FF 'r'     the client reads     FF 't' N N seconds pass
//   FF 'e' N   each open event stream sends an event of N KB
//   FF 'c'     each open event stream closes
//   FF 'f' B N the client sends N times 512 bytes of B
//   FF other   the bytes before and after it arrive apart
#include <llhttp.h>
#include <sanitizer/allocator_interface.h>

#include <algorithm>
#include <chrono>
#include <cstddef>
#include <cstdint>
#include <deque>
#include <memory>
#include <nlohmann/json.hpp>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "fake-client.hpp"
#include "fake-files.hpp"
#include "http/connection.hpp"
#include "http/event-stream.hpp"
#include "http/limits.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "response-parser.hpp"
#include "support.hpp"

namespace lancade::fuzz {
namespace {

/// How much the socket adapter reads at a time.
constexpr std::size_t kRead = 4096;

/// The most the client holds unsent; more is dropped. Held apart from what the server holds.
constexpr std::size_t kClientBuffer = std::size_t{256} * 1024;

/// The most the connection may hold at once, with its adapter's output and its event stream: a
/// head and its trailers, a JSON body, a read, a file piece and an event backlog, each twice over
/// for the room strings and vectors grow by, and 16 KB for the rest.
constexpr std::size_t kMemoryLimit = 2 * (2 * http::kHeadLimit + http::kJsonBodyLimit + kRead +
                                          http::kFileChunk + http::kEventBacklogLimit) +
                                     std::size_t{16} * 1024;

/// How many deadlines may pass in one wait before the connection counts as stuck.
constexpr int kMostTicks = 1000;

/// The memory the process holds, as ASan counts it.
std::size_t allocated() { return __sanitizer_get_current_allocated_bytes(); }

/// One connection, its fixed router, a client, and the socket adapter between them.
class Harness {
 public:
  Harness();
  Harness(const Harness&) = delete;
  Harness& operator=(const Harness&) = delete;
  Harness(Harness&&) = delete;
  Harness& operator=(Harness&&) = delete;
  ~Harness() = default;

  /**
   * @brief Runs the input's bytes and commands.
   * @param input The input.
   */
  void run(std::string_view input);

  /// Checks how the connection ended, once it is gone: each event stream closed once.
  void check_streams() const;

  /// Closes the connection, as the adapter does when the client leaves.
  void close_connection() { connection_.reset(); }

 private:
  /// Builds the fixed router, and the files it serves: a small one, one of several pieces, and
  /// a gzipped one.
  void build_router();

  /**
   * @brief Runs one command.
   * @param command The command's letter.
   * @param input The input after it; its arguments are taken from it.
   */
  void command(char command, std::string_view& input);

  /**
   * @brief The client sends bytes, up to what it can hold unsent.
   * @param bytes The bytes.
   */
  void send(std::string_view bytes);

  /**
   * @brief Lets time pass, ticking the connection at each deadline on the way.
   * @param duration How long.
   */
  void wait(http::Clock::duration duration);

  /// Does what the adapter does whenever something happens: takes output, writes it while the
  /// client reads, and reads while the connection wants input, until nothing more happens.
  void step();

  /// Takes the connection's output, and checks it parses as HTTP.
  void take();

  /// Checks the memory the connection holds, with its adapter's output and event streams.
  void check_memory() const;

  /// Checks the memory the connection holds, and forgets the event streams that closed, as the
  /// stores of its handlers do.
  void settle();

  http::testing::FakeFiles files_;
  http::Router router_;
  std::vector<int> closes_;
  std::vector<std::pair<std::size_t, http::EventStream>> streams_;
  std::deque<bool> heads_;
  llhttp_settings_t request_settings_{};
  llhttp_t requests_{};
  http::testing::ResponseParser responses_;
  std::string client_;
  std::string out_;
  http::TimePoint now_;
  std::unique_ptr<http::Connection> connection_;
  bool reading_ = true;
  bool woken_ = false;
  bool closed_ = false;
  std::size_t baseline_ = 0;
};

Harness::Harness()
    : responses_(
          [this] {
            const bool head = !heads_.empty() && heads_.front();
            if (!heads_.empty()) {
              heads_.pop_front();
            }
            return head;
          },
          0) {
  build_router();
  // A second parser reads what the client sends, to know which responses answer a HEAD.
  llhttp_settings_init(&request_settings_);
  request_settings_.on_message_complete = [](llhttp_t* parser) {
    static_cast<Harness*>(parser->data)->heads_.push_back(parser->method == HTTP_HEAD);
    return 0;
  };
  llhttp_init(&requests_, HTTP_REQUEST, &request_settings_);
  requests_.data = this;
  client_.reserve(kClientBuffer);
  connection_ =
      std::make_unique<http::Connection>(router_, std::string(http::testing::kClientIp), now_);
  connection_->on_wake([this] { woken_ = true; });
  streams_.reserve(16);
  closes_.reserve(64);
}

void Harness::build_router() {
  files_.add("/site/app.js", "console.log('hi');");
  files_.add("/site/video.mp4", std::string(40000, 'v'));
  files_.add("/site/style.css", "\x1f\x8b gzipped", true);
  router_.default_header("X-Frame-Options", "DENY");
  router_.post("/api/json", [](const http::Request& request) {
    return http::Response::json(200, {{"size", request.body().size()}});
  });
  router_.get("/p/:key", [](const http::Request& request) {
    return http::Response::json(
        200, {{"key", request.param("key")}, {"page", request.query("page").value_or("")}});
  });
  router_.files("/assets", files_, "/site");
  router_.get("/api/events", [this](const http::Request& /*request*/) {
    const http::EventStream stream;
    const std::size_t id = closes_.size();
    closes_.push_back(0);
    stream.on_close([this, id] { ++closes_[id]; });
    stream.send("state", "{}");
    streams_.emplace_back(id, stream);
    return http::Response::event_stream(stream);
  });
  router_.fallback([](const http::Request& /*request*/) {
    return http::Response::json(404, {{"error", "not_found"}});
  });
}

void Harness::run(std::string_view input) {
  baseline_ = allocated();
  while (!input.empty()) {
    const std::size_t marker = input.find('\xFF');
    send(input.substr(0, marker));
    input.remove_prefix(std::min(marker, input.size()));
    if (input.size() >= 2 && input[1] == '\xFF') {
      send("\xFF");
      input.remove_prefix(2);
    } else if (input.size() >= 2) {
      const char letter = input[1];
      input.remove_prefix(2);
      command(letter, input);
    } else {
      input = {};
    }
    settle();
  }
  if (closed_ && !connection_->stalled()) {
    require(!responses_.in_response(), "the connection closes only between responses");
  }
}

void Harness::command(char command, std::string_view& input) {
  const auto argument = [&input] {
    const auto value = input.empty() ? 0U : static_cast<unsigned char>(input.front());
    input.remove_prefix(std::min<std::size_t>(1, input.size()));
    return value;
  };
  if (command == 'p' || command == 'r') {
    reading_ = command == 'r';
    step();
  } else if (command == 't') {
    wait(std::chrono::seconds{argument()});
  } else if (command == 'e') {
    const std::string data(std::size_t{argument()} * 1024, 'x');
    for (const auto& [id, stream] : streams_) {
      stream.send("state", data);
    }
  } else if (command == 'c') {
    for (const auto& [id, stream] : streams_) {
      stream.close();
    }
  } else if (command == 'f') {
    const char byte = static_cast<char>(argument());
    send(std::string(std::size_t{argument()} * 512, byte));
  }
  if (std::exchange(woken_, false)) {
    step();
  }
}

void Harness::send(std::string_view bytes) {
  client_.append(bytes.substr(0, client_.capacity() - client_.size()));
  step();
}

void Harness::wait(http::Clock::duration duration) {
  const http::TimePoint until = now_ + duration;
  for (int ticks = 0; !closed_; ++ticks) {
    const auto deadline = connection_->deadline();
    if (!deadline || *deadline > until) {
      break;
    }
    require(ticks < kMostTicks, "each tick moves the connection's deadline on");
    now_ = std::max(now_, *deadline);
    connection_->tick(now_);
    step();
  }
  now_ = until;
}

void Harness::step() {
  while (!closed_) {
    if (out_.empty() && !connection_->stalled()) {
      take();
    }
    if (connection_->stalled() || (out_.empty() && connection_->closing())) {
      closed_ = true;
    } else if (reading_ && !out_.empty()) {
      out_.clear();
    } else if (connection_->wants_input() && !client_.empty()) {
      const std::string_view read = std::string_view(client_).substr(0, kRead);
      llhttp_execute(&requests_, read.data(), read.size());
      connection_->receive(read, now_);
      client_.erase(0, read.size());
      check_memory();
    } else {
      return;
    }
  }
}

void Harness::take() {
  out_ = connection_->take_output(now_);
  require(responses_.parse(out_), "every response parses as HTTP");
  (void)responses_.take();
}

void Harness::check_memory() const {
  require(allocated() <= baseline_ + kMemoryLimit, "the connection holds no more than its limits");
}

void Harness::settle() {
  check_memory();
  std::erase_if(streams_, [this](const auto& stream) { return closes_[stream.first] > 0; });
}

void Harness::check_streams() const {
  require(std::ranges::all_of(closes_, [](int count) { return count == 1; }),
          "each event stream closes exactly once");
}

}  // namespace
}  // namespace lancade::fuzz

/**
 * @brief Runs the input through one connection, then closes it.
 * @param data The input.
 * @param size Its length.
 * @return 0.
 */
extern "C" int LLVMFuzzerTestOneInput(const std::uint8_t* data, std::size_t size) {
  lancade::fuzz::Harness harness;
  harness.run(lancade::fuzz::as_text(data, size));
  harness.close_connection();
  harness.check_streams();
  return 0;
}
