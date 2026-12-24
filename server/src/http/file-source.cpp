#include "http/file-source.hpp"

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <ios>
#include <memory>
#include <optional>
#include <span>
#include <stdexcept>
#include <string>
#include <system_error>
#include <utility>

#include "http/file-time.hpp"

namespace lancade::http {
namespace {

namespace fs = std::filesystem;

/// A file on disk, open for reading. It reads straight into the caller's string, with no buffer
/// of its own, so an open file costs little memory on the chip.
class DiskFile final : public OpenFile {
 public:
  /**
   * @brief A file on disk, not opened yet.
   * @param info What it is.
   */
  explicit DiskFile(const FileInfo& info) : OpenFile(info) {
    stream_.rdbuf()->pubsetbuf(nullptr, 0);
  }

  /**
   * @brief Opens the file.
   * @param path Its path.
   * @return Whether it opened.
   */
  bool open(const fs::path& path) {
    stream_.open(path, std::ios::binary);
    return stream_.is_open();
  }

  bool read(std::uint64_t offset, std::size_t count, std::string& out) override {
    const std::size_t start = out.size();
    out.resize(start + count);
    stream_.clear();
    stream_.seekg(static_cast<std::streamoff>(offset));
    stream_.read(std::span(out).subspan(start).data(), static_cast<std::streamsize>(count));
    const auto got = static_cast<std::size_t>(std::max<std::streamsize>(stream_.gcount(), 0));
    out.resize(start + got);
    return got == count;
  }

 private:
  std::ifstream stream_;
};

/**
 * @brief A path as the file system takes it.
 * @param path The path, UTF-8, which Windows doesn't assume of a `char` path.
 * @return It.
 */
fs::path utf8_path(const std::string& path) { return {std::u8string(path.begin(), path.end())}; }

/**
 * @brief Opens a regular file.
 * @param path Its path.
 * @param gzipped Whether its bytes are gzipped.
 * @return The open file, or null when it can't be read.
 */
std::unique_ptr<OpenFile> open_regular(const fs::path& path, bool gzipped) {
  std::error_code error;
  const std::uintmax_t size = fs::file_size(path, error);
  if (error) {
    return nullptr;
  }
  const fs::file_time_type written = fs::last_write_time(path, error);
  if (error) {
    return nullptr;
  }
  auto file = std::make_unique<DiskFile>(FileInfo{
      .size = size,
      .modified = file_time_to_sys(written),
      .gzipped = gzipped,
  });
  return file->open(path) ? std::move(file) : nullptr;
}

}  // namespace

OpenFile::OpenFile(FileInfo info) : info_(info) {}

const FileInfo& OpenFile::info() const { return info_; }

bool FileSource::exists(const std::string& path) const { return open(path) != nullptr; }

std::unique_ptr<OpenFile> DiskFiles::open(const std::string& path) const {
  const fs::path plain = utf8_path(path);
  std::error_code error;
  const fs::file_status status = fs::status(plain, error);
  if (fs::is_regular_file(status)) {
    return open_regular(plain, false);
  }
  if (status.type() != fs::file_type::not_found) {
    return nullptr;
  }
  fs::path gzipped = plain;
  gzipped += ".gz";
  return fs::is_regular_file(fs::status(gzipped, error)) ? open_regular(gzipped, true) : nullptr;
}

bool DiskFiles::exists(const std::string& path) const {
  std::error_code error;
  return fs::exists(utf8_path(path), error);
}

std::optional<std::string> read_whole_file(const FileSource& files, const std::string& path) {
  const auto file = files.open(path);
  if (!file) {
    if (files.exists(path)) {
      throw std::runtime_error("Could not read " + path);
    }
    return std::nullopt;
  }
  if (file->info().gzipped) {
    throw std::runtime_error(path + " is stored only gzipped, so can't be read whole");
  }
  std::string bytes;
  if (!file->read(0, static_cast<std::size_t>(file->info().size), bytes)) {
    throw std::runtime_error("Could not read " + path);
  }
  return bytes;
}

}  // namespace lancade::http
