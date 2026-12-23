// Response::file: a file sent as Express's `send` sends it.
#include <algorithm>
#include <array>
#include <cstddef>
#include <cstdint>
#include <format>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <utility>

#include "http/conditional.hpp"
#include "http/fields.hpp"
#include "http/file-source.hpp"
#include "http/limits.hpp"
#include "http/range.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/static-path.hpp"

namespace lancade::http {
namespace {

/// A file's bytes, or some of them, read a chunk at a time as the connection writes them.
class FileBody final : public BodySource {
 public:
  /**
   * @brief Sends some of an open file's bytes.
   * @param file The file.
   * @param offset Where to start.
   * @param length How many bytes to send.
   */
  FileBody(std::unique_ptr<OpenFile> file, std::uint64_t offset, std::uint64_t length)
      : file_(std::move(file)), offset_(offset), left_(length), length_(length) {}

  [[nodiscard]] std::optional<std::uint64_t> length() const override { return length_; }

  bool pull(std::string& out) override {
    if (!file_) {
      return false;
    }
    const auto count = static_cast<std::size_t>(std::min<std::uint64_t>(left_, kFileChunk));
    if (!file_->read(offset_, count, out)) {
      // Cut short since it was opened: the connection closes, as the length can't be kept.
      file_.reset();
      return false;
    }
    offset_ += count;
    left_ -= count;
    if (left_ == 0) {
      file_.reset();
    }
    return left_ > 0;
  }

  void stop() noexcept override { file_.reset(); }

 private:
  std::unique_ptr<OpenFile> file_;
  std::uint64_t offset_;
  std::uint64_t left_;
  std::uint64_t length_;
};

/// The type of each kind of file the server sends, by extension, as Node's `mime` names them.
constexpr std::array<std::pair<std::string_view, std::string_view>, 12> kTypes{{
    {"css", "text/css; charset=UTF-8"},
    {"html", "text/html; charset=UTF-8"},
    {"ico", "image/x-icon"},
    {"jpeg", "image/jpeg"},
    {"jpg", "image/jpeg"},
    {"js", "application/javascript; charset=UTF-8"},
    {"json", "application/json; charset=UTF-8"},
    {"mp4", "video/mp4"},
    {"png", "image/png"},
    {"svg", "image/svg+xml"},
    {"txt", "text/plain; charset=UTF-8"},
    {"webp", "image/webp"},
}};

/**
 * @brief A file's type, from its extension in any case.
 * @param path The file's path.
 * @return Its type, or `application/octet-stream` for any other extension, or none.
 */
std::string_view content_type(std::string_view path) {
  const std::string_view name = path.substr(path.find_last_of('/') + 1);
  const std::size_t dot = name.find_last_of('.');
  if (dot == std::string_view::npos) {
    return "application/octet-stream";
  }
  const std::string_view extension = name.substr(dot + 1);
  const auto* found = std::ranges::find_if(
      kTypes, [extension](const auto& type) { return same_name(type.first, extension); });
  return found == kTypes.end() ? "application/octet-stream" : found->second;
}

/**
 * @brief A file's validators: its ETag as Node's `etag` writes it (weak, from its size and
 * time, such as `W/"a-b690b435e2"`), and its `Last-Modified`.
 * @param info The file.
 * @return Them.
 */
Validators validators_of(const FileInfo& info) {
  return {
      .etag = std::format(R"(W/"{:x}-{:x}")", info.size, info.modified.time_since_epoch().count()),
      .last_modified = format_http_date(info.modified)};
}

/**
 * @brief The answer for a file the client holds no fresh copy of: all of it, the one part a
 * `Range` asks for, or 416 when no part fits.
 * @param request The request.
 * @param file The file.
 * @param path Its path, for its type.
 * @param validators Its validators, for `If-Range`.
 * @return The response, without the headers every answer about the file carries.
 */
Response send_body(const Request& request, std::unique_ptr<OpenFile> file, std::string_view path,
                   const Validators& validators) {
  const FileInfo info = file->info();
  const RangeAnswer range = range_fresh(request, validators)
                                ? read_range(request.header("Range"), info.size)
                                : RangeAnswer{};
  if (range.kind == RangeAnswer::Kind::unsatisfiable) {
    return std::move(Response::error(416, "range_not_satisfiable")
                         .header("Content-Range", std::format("bytes */{}", info.size)));
  }
  const bool part = range.kind == RangeAnswer::Kind::part;
  const std::uint64_t first = part ? range.first : 0;
  const std::uint64_t length = part ? range.last - range.first + 1 : info.size;
  Response response = Response::streamed(
      part ? 206 : 200, std::make_shared<FileBody>(std::move(file), first, length));
  if (part) {
    response.header("Content-Range",
                    std::format("bytes {}-{}/{}", range.first, range.last, info.size));
  }
  response.header("Content-Type", content_type(path));
  if (info.gzipped) {
    response.header("Content-Encoding", "gzip");
  }
  return response;
}

}  // namespace

Response Response::static_file(const Request& request, const FileSource& files,
                               std::string_view folder, std::string_view rest) {
  const auto path = static_file_path(folder, rest);
  return path ? file(request, files, *path) : next();
}

Response Response::file(const Request& request, const FileSource& files, const std::string& path) {
  std::unique_ptr<OpenFile> file = files.open(path);
  if (!file) {
    return next();
  }
  const FileInfo info = file->info();
  const Validators validators = validators_of(info);
  Response response = fresh(request, validators)
                          ? empty(304)
                          : send_body(request, std::move(file), path, validators);
  response.header("Accept-Ranges", "bytes");
  response.header("Cache-Control", "public, max-age=0");
  response.header("Last-Modified", validators.last_modified);
  response.header("ETag", validators.etag);
  if (info.gzipped) {
    // Sent gzipped to every client, so a cache keeps it apart from a plain copy.
    response.header("Vary", "Accept-Encoding");
  }
  return response;
}

}  // namespace lancade::http
