// A folder of a test's own under the system's temporary folder.
#pragma once

#include <chrono>
#include <filesystem>
#include <format>
#include <fstream>
#include <random>
#include <string>
#include <string_view>
#include <system_error>

#include "http/fake-files.hpp"

namespace lancade::testing {

/// A folder of its own under the system's temporary folder, removed with everything in it.
class TemporaryFolder {
 public:
  TemporaryFolder()
      : path_(std::filesystem::temp_directory_path() /
              std::format("lancade-test-{}", std::random_device{}())) {
    std::filesystem::create_directories(path_);
  }

  ~TemporaryFolder() {
    std::error_code ignored;
    std::filesystem::remove_all(path_, ignored);
  }

  TemporaryFolder(const TemporaryFolder&) = delete;
  TemporaryFolder& operator=(const TemporaryFolder&) = delete;
  TemporaryFolder(TemporaryFolder&&) = delete;
  TemporaryFolder& operator=(TemporaryFolder&&) = delete;

  /**
   * @brief Writes a file in the folder, dated as the fake files are (`http::testing::kModified`).
   * @param name Its name.
   * @param bytes Its bytes.
   */
  void write(std::string_view name, std::string_view bytes) const {
    const std::filesystem::path file = path_ / name;
    std::ofstream(file, std::ios::binary) << bytes;
    std::filesystem::last_write_time(file,
                                     std::chrono::file_clock::from_sys(http::testing::kModified));
  }

  /**
   * @brief A file's path in the folder.
   * @param name Its name.
   * @return Its path, as UTF-8.
   */
  [[nodiscard]] std::string file(std::string_view name) const { return (path_ / name).string(); }

  /**
   * @brief The folder's path.
   * @return It, as UTF-8.
   */
  [[nodiscard]] std::string path() const { return path_.string(); }

 private:
  std::filesystem::path path_;
};

}  // namespace lancade::testing
