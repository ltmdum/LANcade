#include "http/range.hpp"

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <optional>
#include <string_view>
#include <vector>

#include "http/text.hpp"

namespace lancade::http {
namespace {

/// One byte range: its first and last bytes.
struct Span {
  std::uint64_t first;
  std::uint64_t last;
};

/**
 * @brief Reads a number as JavaScript's `parseInt(text, 10)` does: after any spaces or tabs and
 * a `+`, the digits up to anything else. Values too large to hold stay at the largest.
 * @param text The text.
 * @return The number, or nullopt when no digit comes first.
 */
std::optional<std::uint64_t> js_int(std::string_view text) {
  text = trim(text);
  if (text.starts_with('+')) {
    text.remove_prefix(1);
  }
  constexpr std::uint64_t kMost = std::numeric_limits<std::uint64_t>::max();
  std::optional<std::uint64_t> value;
  for (const char digit : text) {
    if (digit < '0' || digit > '9') {
      break;
    }
    const auto added = static_cast<std::uint64_t>(digit - '0');
    value = value.value_or(0) > (kMost - added) / 10 ? kMost : value.value_or(0) * 10 + added;
  }
  return value;
}

/**
 * @brief Reads one range of a list, such as `2-5`, `7-` or `-3`.
 * @param spec The range.
 * @param size The file's size.
 * @return The bytes it names, or nullopt when it is malformed or doesn't fit in the file.
 */
std::optional<Span> one_range(std::string_view spec, std::uint64_t size) {
  const std::size_t dash = spec.find('-');
  const auto start = js_int(spec.substr(0, dash));
  // As JavaScript's `split('-')[1]`: what lies between the first dash and any second one, which
  // reads as no number when there's no dash.
  const std::string_view after = dash == std::string_view::npos ? "" : spec.substr(dash + 1);
  const auto end = js_int(after.substr(0, after.find('-')));
  if (size == 0) {
    return std::nullopt;
  }
  if (!start) {
    // The last `end` bytes.
    return end && *end > 0 && *end <= size ? std::optional(Span{size - *end, size - 1})
                                           : std::nullopt;
  }
  const std::uint64_t last = std::min(end.value_or(size - 1), size - 1);
  return *start <= last ? std::optional(Span{*start, last}) : std::nullopt;
}

}  // namespace

RangeAnswer read_range(std::string_view header, std::uint64_t size) {
  constexpr std::string_view kUnit = "bytes=";
  header = trim(header, " ");
  if (!header.starts_with(kUnit)) {
    return {};
  }
  std::vector<Span> spans;
  for (const std::string_view part : split(header.substr(kUnit.size()), ',')) {
    if (const auto span = one_range(part, size)) {
      spans.push_back(*span);
    }
  }
  if (spans.empty()) {
    return {.kind = RangeAnswer::Kind::unsatisfiable};
  }
  std::ranges::sort(spans, {}, &Span::first);
  Span combined = spans.front();
  for (const Span& span : spans) {
    if (span.first > combined.last + 1) {
      return {};
    }
    combined.last = std::max(combined.last, span.last);
  }
  return {.kind = RangeAnswer::Kind::part, .first = combined.first, .last = combined.last};
}

}  // namespace lancade::http
