// fuzz_path: path decoding and static path resolution. The input is a request target. A path it
// resolves to, directly or through a static route, stays inside its folder and never names a
// dotfile.
#include <cstddef>
#include <cstdint>
#include <memory>
#include <string>
#include <string_view>

#include "fake-files.hpp"
#include "http/file-source.hpp"
#include "http/router.hpp"
#include "http/static-path.hpp"
#include "support.hpp"

namespace lancade::fuzz {
namespace {

/// The folder the static route serves.
constexpr std::string_view kFolder = "/srv/site";

/**
 * @brief Whether a path names a file inside the folder, and no dotfile, on any system the server
 * runs on: below the folder, every name between separators (`/`, or `\` on Windows) is non-empty
 * and doesn't start with `.` (so isn't `.` or `..` either), and no `:` (a Windows drive or
 * stream) or NUL (where C stops reading) appears.
 * @param path The path.
 * @return True when it is inside.
 */
bool inside(std::string_view path) {
  if (!path.starts_with(std::string(kFolder) + "/") ||
      path.find_first_of(std::string_view(":\0", 2)) != std::string_view::npos) {
    return false;
  }
  std::string_view rest = path.substr(kFolder.size() + 1);
  while (true) {
    const std::size_t end = rest.find_first_of("/\\");
    const std::string_view name = rest.substr(0, end);
    if (name.empty() || name.starts_with('.')) {
      return false;
    }
    if (end == std::string_view::npos) {
      return true;
    }
    rest.remove_prefix(end + 1);
  }
}

/// Files that a static route over the folder could be tricked into opening, which checks every
/// path it is asked to open.
class CheckedFiles final : public http::FileSource {
 public:
  /// Holds a file and a nested one in the folder, a dotfile, and a file beside the folder.
  CheckedFiles() {
    files_.add("/srv/site/app.js", "app");
    files_.add("/srv/site/docs/readme.md", "readme");
    files_.add("/srv/site/.env", "secret");
    files_.add("/srv/secret.txt", "secret");
  }

  /// @copydoc http::FileSource::open
  [[nodiscard]] std::unique_ptr<http::OpenFile> open(const std::string& path) const override {
    require(inside(path), "a static route opens only files inside its folder, and no dotfile");
    return files_.open(path);
  }

 private:
  http::testing::FakeFiles files_;
};

}  // namespace
}  // namespace lancade::fuzz

/**
 * @brief Resolves the input as a path below the folder, then sends it as a request target to a
 * router that serves the folder at `/assets`, unless it holds a line break, which would end the
 * request line.
 * @param data The input.
 * @param size Its length.
 * @return 0.
 */
extern "C" int LLVMFuzzerTestOneInput(const std::uint8_t* data, std::size_t size) {
  using namespace lancade;
  const std::string_view target = fuzz::as_text(data, size);
  if (const auto path = http::static_file_path(fuzz::kFolder, target)) {
    fuzz::require(fuzz::inside(*path), "a resolved path is inside its folder, and no dotfile");
  }
  if (target.find_first_of("\r\n") != std::string_view::npos) {
    return 0;
  }
  const fuzz::CheckedFiles files;
  http::Router router;
  router.files("/assets", files, std::string(fuzz::kFolder));
  (void)fuzz::exchange(router, target, "");
  return 0;
}
