#include "desktop/root-folder.hpp"

#include <array>
#include <cstdint>
#include <filesystem>
#include <optional>
#include <system_error>

#if defined(_WIN32)
#include <windows.h>
#elif defined(__APPLE__)
#include <mach-o/dyld.h>
#endif

namespace lancade {
namespace {

/// The file that marks the root folder.
constexpr const char* kRootMarker = "games.config.json";

/**
 * @brief The running program's path as the operating system gives it.
 * @return It, or nullopt where the operating system can't say.
 */
std::optional<std::filesystem::path> os_executable_path() {
#if defined(_WIN32)
  std::array<wchar_t, 32768> path{};
  const DWORD length = GetModuleFileNameW(nullptr, path.data(), static_cast<DWORD>(path.size()));
  if (length == 0 || length == path.size()) {
    return std::nullopt;
  }
  return std::filesystem::path(path.data());
#elif defined(__APPLE__)
  std::array<char, 4096> path{};
  auto size = static_cast<std::uint32_t>(path.size());
  if (_NSGetExecutablePath(path.data(), &size) != 0) {
    return std::nullopt;
  }
  return std::filesystem::path(path.data());
#else
  std::error_code error;
  auto path = std::filesystem::read_symlink("/proc/self/exe", error);
  if (error) {
    return std::nullopt;
  }
  return path;
#endif
}

}  // namespace

std::optional<std::filesystem::path> find_root_folder(const std::filesystem::path& start) {
  std::error_code error;
  auto folder = std::filesystem::weakly_canonical(start, error);
  if (error) {
    return std::nullopt;
  }
  while (true) {
    std::error_code missing;
    if (std::filesystem::is_regular_file(folder / kRootMarker, missing)) {
      return folder;
    }
    if (folder == folder.parent_path()) {
      return std::nullopt;
    }
    folder = folder.parent_path();
  }
}

std::filesystem::path executable_path(const char* argv0) {
  if (auto path = os_executable_path()) {
    return *path;
  }
  std::error_code error;
  return std::filesystem::weakly_canonical(std::filesystem::absolute(argv0, error), error);
}

}  // namespace lancade
