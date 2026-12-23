// How the server reports what happens to its host program.
#pragma once

#include <cstdint>
#include <functional>
#include <string_view>

namespace lancade {

/// How important a log message is. A desktop host prints `info` to stdout and the others to
/// stderr, as Node's `console.log`, `console.warn` and `console.error` do.
enum class LogLevel : std::uint8_t { info, warn, error };

/// Where the server sends its log messages: a level and one line, with no newline.
using Log = std::function<void(LogLevel, std::string_view)>;

}  // namespace lancade
