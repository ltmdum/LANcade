// The one module every file is read through, by path: the disk on every host (the beacon's
// packed assets are a LittleFS folder), or a fake in tests.
#pragma once

#include <chrono>
#include <cstddef>
#include <cstdint>
#include <memory>
#include <optional>
#include <string>

namespace lancade::http {

/// What a stored file is, as its `ETag`, `Last-Modified` and encoding are built from.
struct FileInfo {
  /// How many bytes are stored.
  std::uint64_t size = 0;
  /// When it was last written; on the beacon, when it was packed.
  std::chrono::sys_time<std::chrono::milliseconds> modified;
  /// Whether the stored bytes are gzipped, so are sent with `Content-Encoding: gzip`.
  bool gzipped = false;
};

/// A file opened for reading. It closes when destroyed.
class OpenFile {
 public:
  /**
   * @brief A file opened for reading.
   * @param info What it is.
   */
  explicit OpenFile(FileInfo info);
  OpenFile(const OpenFile&) = delete;
  OpenFile& operator=(const OpenFile&) = delete;
  OpenFile(OpenFile&&) = delete;
  OpenFile& operator=(OpenFile&&) = delete;
  virtual ~OpenFile() = default;

  /**
   * @brief What the file is.
   * @return It, as it was when opened.
   */
  [[nodiscard]] const FileInfo& info() const;

  /**
   * @brief Reads some of the stored bytes.
   * @param offset Where to start.
   * @param count How many to read.
   * @param out Where to append them.
   * @return True when all of them were read; false when the file ended first or failed.
   */
  virtual bool read(std::uint64_t offset, std::size_t count, std::string& out) = 0;

 private:
  FileInfo info_;
};

/// Where files are read from, by path.
class FileSource {
 public:
  FileSource() = default;
  FileSource(const FileSource&) = delete;
  FileSource& operator=(const FileSource&) = delete;
  FileSource(FileSource&&) = delete;
  FileSource& operator=(FileSource&&) = delete;
  virtual ~FileSource() = default;

  /**
   * @brief Opens a file.
   * @param path Its path, UTF-8.
   * @return The open file, or null when there is no such file or the path names a folder.
   */
  [[nodiscard]] virtual std::unique_ptr<OpenFile> open(const std::string& path) const = 0;

  /**
   * @brief Whether anything is at a path, a folder included, as Node's `fs.existsSync` says.
   * @param path The path, UTF-8.
   * @return True when something is; by default, when it opens.
   */
  [[nodiscard]] virtual bool exists(const std::string& path) const;
};

/// Files on disk. When `x` is missing and `x.gz` exists, opening `x` opens `x.gz`, marked
/// gzipped: the beacon stores text only gzipped, so its chip needs no compressor.
class DiskFiles final : public FileSource {
 public:
  /// @copydoc FileSource::open
  [[nodiscard]] std::unique_ptr<OpenFile> open(const std::string& path) const override;

  /// @copydoc FileSource::exists
  [[nodiscard]] bool exists(const std::string& path) const override;
};

/**
 * @brief Reads a whole file, such as the games config or a word list.
 * @param files Where files are read.
 * @param path The file's path, UTF-8.
 * @return Its bytes, or nullopt when nothing is there.
 * @throws std::runtime_error When something is there that can't be read to its end, such as a
 * folder or a file that can't be opened, or a file stored only gzipped (`x.gz`), which this
 * doesn't inflate.
 */
[[nodiscard]] std::optional<std::string> read_whole_file(const FileSource& files,
                                                         const std::string& path);

}  // namespace lancade::http
