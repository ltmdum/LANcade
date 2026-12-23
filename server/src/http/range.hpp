// The `Range` header, read as Express's `send` reads it with `range-parser`.
#pragma once

#include <cstdint>
#include <string_view>

namespace lancade::http {

/// What a `Range` header asks of a file.
struct RangeAnswer {
  /// How the file is answered.
  enum class Kind : std::uint8_t {
    /// All of it, with 200: no range, another unit, or several ranges.
    whole,
    /// One part, with 206.
    part,
    /// Nothing, with 416: no range fits in the file.
    unsatisfiable,
  };

  Kind kind = Kind::whole;
  /// The part's first and last bytes, for `part`.
  std::uint64_t first = 0;
  std::uint64_t last = 0;
};

/**
 * @brief Reads a `Range` header as `range-parser` does, combining ranges that overlap or touch:
 * numbers are read as JavaScript's `parseInt`, `n` means `n-`, a range that doesn't fit is
 * skipped, and an end past the file is cut to it.
 * @param header The header; empty when none was sent.
 * @param size The file's size.
 * @return What it asks.
 */
[[nodiscard]] RangeAnswer read_range(std::string_view header, std::uint64_t size);

}  // namespace lancade::http
