// Files read from disk, in a temporary folder, through a static folder on the connection seam.
#include "http/file-source.hpp"

#include <catch2/catch_test_macros.hpp>
#include <catch2/matchers/catch_matchers_string.hpp>
#include <chrono>
#include <filesystem>
#include <format>
#include <optional>
#include <string>
#include <string_view>

#include "fake-client.hpp"
#include "fake-files.hpp"
#include "http/router.hpp"
#include "temporary-folder.hpp"

namespace lancade::http {
namespace {

using lancade::testing::TemporaryFolder;
using testing::FakeClient;
using testing::header;
using testing::kModifiedHeader;
using testing::raw_request;
using testing::reply;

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

TEST_CASE(
    "A whole file reads through the file module: nothing when missing, an error when cut short "
    "or stored only gzipped") {
  testing::FakeFiles files;
  files.add("/config.json", "{}");
  files.add("/cut.json", "0123456789");
  files.cut("/cut.json", 4);
  // As DiskFiles opens words.json when only words.json.gz is there.
  files.add("/words.json", "\x1f\x8b", true);

  CHECK(read_whole_file(files, "/config.json") == "{}");
  CHECK(read_whole_file(files, "/missing.json") == std::nullopt);
  CHECK_THROWS_WITH(read_whole_file(files, "/cut.json"), "Could not read /cut.json");
  CHECK_THROWS_WITH(read_whole_file(files, "/words.json"),
                    "/words.json is stored only gzipped, so can't be read whole");
}

}  // namespace
}  // namespace lancade::http
