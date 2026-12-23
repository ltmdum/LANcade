// Files read from disk, in a temporary folder, through a static folder on the connection seam.
#include "http/file-source.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <filesystem>
#include <format>
#include <fstream>
#include <random>
#include <string>
#include <string_view>

#include "fake-client.hpp"
#include "fake-files.hpp"
#include "http/router.hpp"

namespace lancade::http {
namespace {

using testing::FakeClient;
using testing::header;
using testing::kModified;
using testing::kModifiedHeader;
using testing::raw_request;
using testing::reply;

/// A folder of its own under the system's temporary folder, removed with everything in it.
class TemporaryFolder {
 public:
  TemporaryFolder()
      : path_(std::filesystem::temp_directory_path() /
              std::format("lancade-files-{}", std::random_device{}())) {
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
   * @brief Writes a file in the folder, dated kModified.
   * @param name Its name.
   * @param bytes Its bytes.
   */
  void write(std::string_view name, std::string_view bytes) const {
    const std::filesystem::path file = path_ / name;
    std::ofstream(file, std::ios::binary) << bytes;
    std::filesystem::last_write_time(file, std::chrono::file_clock::from_sys(kModified));
  }

  /**
   * @brief The folder's path.
   * @return It, as UTF-8.
   */
  [[nodiscard]] std::string path() const { return path_.string(); }

 private:
  std::filesystem::path path_;
};

TEST_CASE("On disk, a missing file whose .gz is there is sent as it, gzipped, with its own type") {
  const TemporaryFolder folder;
  folder.write("app.js.gz", "GZIPPED");
  folder.write("app.css", "plain");
  const DiskFiles disk;
  Router router;
  router.files("/files", disk, folder.path());
  FakeClient client(router);
  const auto get = [&client](std::string_view target, const std::string& line) {
    return reply(client.send(
        raw_request(std::format("GET {} HTTP/1.1", target), {"Accept-Encoding: identity", line})));
  };

  const auto gzipped = get("/files/app.js", "Range: bytes=1-2");
  const auto plain = get("/files/app.css", "X-Range: none");

  CHECK(gzipped.status == 206);
  CHECK(gzipped.body == "ZI");
  CHECK(header(gzipped, "Content-Range") == "bytes 1-2/7");
  CHECK(header(gzipped, "Content-Encoding") == "gzip");
  CHECK(header(gzipped, "Content-Type") == "application/javascript; charset=UTF-8");
  CHECK(header(gzipped, "Last-Modified") == kModifiedHeader);
  CHECK(plain.body == "plain");
  CHECK(header(plain, "Content-Encoding").empty());
}

TEST_CASE("On disk, a folder, or a missing file with no .gz, is not a file") {
  const TemporaryFolder folder;
  std::filesystem::create_directories(std::filesystem::path(folder.path()) / "games");
  folder.write("games.gz", "not for a folder");
  const DiskFiles disk;
  Router router;
  router.files("/files", disk, folder.path());
  FakeClient client(router);

  for (const auto* target : {"/files/games", "/files/missing.js"}) {
    INFO(target);
    CHECK(reply(client.send(raw_request(std::format("GET {} HTTP/1.1", target)))).status == 404);
  }
}

}  // namespace
}  // namespace lancade::http
