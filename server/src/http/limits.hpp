// The HTTP layer's hard limits, the same on every target and sized for the chip (LANcade#29).
#pragma once

#include <chrono>
#include <cstddef>

namespace lancade::http {

/// The clock every HTTP timer reads: Asio's steady clock, never the game clock, so moving the
/// game clock can't drop connections.
using SteadyClock = std::chrono::steady_clock;

/// A moment on the HTTP layer's clock.
using TimePoint = SteadyClock::time_point;

/// A head is refused with 431 once its target, header names and values reach this many bytes,
/// counted as Node counts them, so the largest head read is one byte under.
inline constexpr std::size_t kHeadLimit = std::size_t{16} * 1024;

/// The most header lines a head may have; one more is refused with 431, so tiny headers can't
/// cost more memory than the head limit allows.
inline constexpr std::size_t kHeaderCountLimit = 100;

/// The largest JSON body read; one byte more is refused with 413.
inline constexpr std::size_t kJsonBodyLimit = std::size_t{10} * 1024;

/// How long a connection may wait for the first byte of its next request before it closes.
inline constexpr std::chrono::seconds kIdleLimit{5};

/// How long a request's head may take to arrive, from its first byte, before 408 and a close.
inline constexpr std::chrono::seconds kHeadTimeLimit{10};

/// How long a whole request may take to arrive, from its first byte, before 408 and a close.
inline constexpr std::chrono::seconds kRequestTimeLimit{30};

/// How long output taken may wait to be written, as when a phone stops reading a file, before
/// the connection closes.
inline constexpr std::chrono::seconds kStallLimit{60};

/// How many bytes of a file are read at a time.
inline constexpr std::size_t kFileChunk = std::size_t{16} * 1024;

/// The most bytes an event stream holds unsent, while the phone reads slower than events come;
/// an event that would pass it replaces them, and one over it on its own ends the stream.
inline constexpr std::size_t kEventBacklogLimit = std::size_t{64} * 1024;

/// How often an open event stream sends a `:heartbeat` comment, from when it opens.
inline constexpr std::chrono::seconds kHeartbeatInterval{30};

/// How long the listener waits to accept again after an accept fails while it still listens,
/// such as when the process has no file descriptors left.
inline constexpr std::chrono::milliseconds kAcceptRetryDelay{500};

/// The most connections open at once; the listener stops accepting until one closes.
inline constexpr std::size_t kConnectionLimit = 64;

/// The most connections open at once from one device; another one is closed.
inline constexpr std::size_t kDeviceConnectionLimit = 16;

}  // namespace lancade::http
