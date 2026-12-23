// A file source held in memory, so tests choose each file's bytes, time and encoding.
#pragma once

#include <chrono>
#include <map>
#include <memory>
#include <string>
#include <string_view>

#include "http/file-source.hpp"

namespace lancade::http::testing {

/// When every fake file was written unless a test says otherwise: Sun, 06 Nov 1994 08:49:37 GMT
/// and 250 ms.
inline constexpr std::chrono::sys_time<std::chrono::milliseconds> kModified{
    std::chrono::milliseconds{784111777250}};

/// The `Last-Modified` of a file written at kModified.
inline constexpr std::string_view kModifiedHeader = "Sun, 06 Nov 1994 08:49:37 GMT";

/// A fake file's stored bytes. Not a bare `std::string`: Catch2, built with RTTI, makes
/// `shared_ptr<std::string>` too, and UBSan then reads ours as having a bad vtable.
struct StoredBytes {
  std::string bytes;
};

/// Files in memory, by path. Folders aren't files, so opening one opens nothing.
class FakeFiles final : public FileSource {
 public:
  /**
   * @brief Adds a file, written at kModified.
   * @param path Its path.
   * @param bytes Its stored bytes.
   * @param gzipped Whether they are gzipped.
   */
  void add(const std::string& path, std::string bytes, bool gzipped = false);

  /**
   * @brief Cuts a file short, as if it were rewritten while open: reads past the cut come up
   * short.
   * @param path Its path.
   * @param size How many bytes are left.
   */
  void cut(const std::string& path, std::size_t size);

  /// @copydoc FileSource::open
  [[nodiscard]] std::unique_ptr<OpenFile> open(const std::string& path) const override;

 private:
  /// Each file's stored bytes, shared with the files open on it.
  std::map<std::string, std::shared_ptr<StoredBytes>, std::less<>> bytes_;
  /// Each file's info.
  std::map<std::string, FileInfo, std::less<>> info_;
};

}  // namespace lancade::http::testing
