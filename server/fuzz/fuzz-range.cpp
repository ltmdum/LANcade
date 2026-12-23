// fuzz_range: `Range` and `If-Range` against a fuzzed file size. The input is three lines: the
// file's size in decimal, the `Range` header, and the `If-Range` header, where `etag` and `date`
// stand for the file's current ETag and Last-Modified. Every 206 lies inside the file, with a
// `Content-Range` that agrees with its body; a 200 is the whole file; a 416 names the size.
#include <algorithm>
#include <charconv>
#include <chrono>
#include <cstddef>
#include <cstdint>
#include <format>
#include <memory>
#include <optional>
#include <string>
#include <string_view>

#include "http/file-source.hpp"
#include "http/limits.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "support.hpp"

namespace lancade::fuzz {
namespace {

/// How much of a body is read: a few of the file's pieces, enough to see each lines up.
constexpr std::size_t kBodyRead = 3 * http::kFileChunk;

/**
 * @brief The byte at an offset of every fuzzed file, which differs from its neighbours' so a
 * body read from the wrong offset shows.
 * @param offset The offset.
 * @return The byte.
 */
char byte_at(std::uint64_t offset) {
  return static_cast<char>((offset * 0x9E3779B97F4A7C15ULL) >> 56U);
}

/// A file of any size, up to 2^64 - 1 bytes, whose bytes are made as they are read.
class PatternFile final : public http::OpenFile {
 public:
  using OpenFile::OpenFile;

  bool read(std::uint64_t offset, std::size_t count, std::string& out) override {
    const std::uint64_t size = info().size;
    const auto found =
        static_cast<std::size_t>(std::min<std::uint64_t>(count, size - std::min(offset, size)));
    for (std::size_t index = 0; index < found; ++index) {
      out += byte_at(offset + index);
    }
    return found == count;
  }
};

/// Holds the one file, of the size the input gives.
class PatternFiles final : public http::FileSource {
 public:
  /**
   * @brief Holds a file of a size.
   * @param size Its size.
   */
  explicit PatternFiles(std::uint64_t size) : size_(size) {}

  /// @copydoc http::FileSource::open
  [[nodiscard]] std::unique_ptr<http::OpenFile> open(const std::string& /*path*/) const override {
    return std::make_unique<PatternFile>(http::FileInfo{
        .size = size_, .modified = std::chrono::sys_time<std::chrono::milliseconds>{}});
  }

 private:
  std::uint64_t size_;
};

/**
 * @brief Reads a whole decimal number.
 * @param text The text.
 * @return Its value, or nullopt unless all of it is one number that fits.
 */
std::optional<std::uint64_t> number(std::string_view text) {
  std::uint64_t value = 0;
  const auto [end, error] = std::from_chars(text.data(), text.data() + text.size(), value);
  return error == std::errc{} && end == text.data() + text.size() && !text.empty()
             ? std::optional(value)
             : std::nullopt;
}

/**
 * @brief Checks that a body holds the file's bytes from an offset, up to what was read of it.
 * @param reply The response.
 * @param first Where its bytes start in the file.
 * @param length How many bytes it says it carries.
 */
void check_body(const Reply& reply, std::uint64_t first, std::uint64_t length) {
  require(http::testing::header(reply, "Content-Length") == std::to_string(length),
          "Content-Length is the length of the bytes sent");
  require(reply.body.size() == std::min<std::uint64_t>(length, kBodyRead),
          "the body carries the bytes it says");
  for (std::size_t index = 0; index < reply.body.size(); ++index) {
    require(reply.body[index] == byte_at(first + index), "the body is the file's bytes");
  }
}

/**
 * @brief Checks a 206: its `Content-Range` lies inside the file and agrees with its body.
 * @param reply The response.
 * @param size The file's size.
 */
void check_part(const Reply& reply, std::uint64_t size) {
  const std::string range = http::testing::header(reply, "Content-Range");
  const std::size_t dash = range.find('-');
  const std::size_t slash = range.find('/');
  require(range.starts_with("bytes ") && dash != std::string::npos && slash > dash &&
              slash != std::string::npos,
          "a 206 has a Content-Range");
  const auto first = number(std::string_view(range).substr(6, dash - 6));
  const auto last = number(std::string_view(range).substr(dash + 1, slash - dash - 1));
  if (!first || !last || *first > *last || *last >= size ||
      number(std::string_view(range).substr(slash + 1)) != size) {
    fail("a 206's Content-Range lies inside the file");
  }
  check_body(reply, *first, *last - *first + 1);
}

}  // namespace
}  // namespace lancade::fuzz

/**
 * @brief Asks for a range of a file of the input's size, and checks the answer.
 * @param data The input.
 * @param size Its length.
 * @return 0, or -1 for an input without a size, so libFuzzer drops it.
 */
extern "C" int LLVMFuzzerTestOneInput(const std::uint8_t* data, std::size_t size) {
  using namespace lancade;
  std::string_view input = fuzz::as_text(data, size);
  const auto file_size = fuzz::number(fuzz::next_line(input));
  if (!file_size) {
    return -1;
  }
  const fuzz::PatternFiles files(*file_size);
  http::Router router;
  router.get("/file", [&files](const http::Request& request) {
    return http::Response::file(request, files, "/file.bin");
  });
  const fuzz::Reply plain = fuzz::exchange(router, "/file", "");
  const std::string range = fuzz::header_value(fuzz::next_line(input));
  std::string if_range = fuzz::header_value(fuzz::next_line(input));
  if (if_range == "etag" || if_range == "date") {
    if_range = http::testing::header(plain, if_range == "etag" ? "ETag" : "Last-Modified");
  }
  const fuzz::Reply reply =
      fuzz::exchange(router, "/file", std::format("Range: {}\r\nIf-Range: {}\r\n", range, if_range),
                     fuzz::kBodyRead);
  if (reply.status == 206) {
    fuzz::check_part(reply, *file_size);
  } else if (reply.status == 416) {
    fuzz::require(
        http::testing::header(reply, "Content-Range") == std::format("bytes */{}", *file_size),
        "a 416 names the file's size");
  } else {
    fuzz::require(reply.status == 200, "a file is answered with 200, 206 or 416");
    fuzz::require(http::testing::header(reply, "Content-Range").empty(), "a 200 has no range");
    fuzz::check_body(reply, 0, *file_size);
  }
  return 0;
}
