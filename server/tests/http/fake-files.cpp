#include "fake-files.hpp"

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <memory>
#include <string>
#include <utility>

namespace lancade::http::testing {
namespace {

/// A fake file open for reading, which reads the bytes its source holds now.
class FakeOpenFile final : public OpenFile {
 public:
  /**
   * @brief Opens a fake file.
   * @param info What it is.
   * @param bytes Its bytes, as its source holds them.
   */
  FakeOpenFile(const FileInfo& info, std::shared_ptr<const StoredBytes> bytes)
      : OpenFile(info), bytes_(std::move(bytes)) {}

  bool read(std::uint64_t offset, std::size_t count, std::string& out) override {
    const std::string& stored = bytes_->bytes;
    const auto start = static_cast<std::size_t>(std::min<std::uint64_t>(offset, stored.size()));
    const std::size_t found = std::min(count, stored.size() - start);
    out.append(stored, start, found);
    return found == count;
  }

 private:
  std::shared_ptr<const StoredBytes> bytes_;
};

}  // namespace

void FakeFiles::add(const std::string& path, std::string bytes, bool gzipped) {
  info_[path] = {.size = bytes.size(), .modified = kModified, .gzipped = gzipped};
  bytes_[path] = std::make_shared<StoredBytes>(StoredBytes{std::move(bytes)});
}

void FakeFiles::cut(const std::string& path, std::size_t size) {
  bytes_.at(path)->bytes.resize(size);
}

std::unique_ptr<OpenFile> FakeFiles::open(const std::string& path) const {
  const auto found = info_.find(path);
  if (found == info_.end()) {
    return nullptr;
  }
  return std::make_unique<FakeOpenFile>(found->second, bytes_.at(path));
}

}  // namespace lancade::http::testing
