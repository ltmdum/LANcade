// A file's times on the system clock, and back. MSVC 2022's file_clock has no to_sys or from_sys,
// and its clock_cast loads the time zone database (from ICU, which older Windows lacks), so there
// its times, which count from Windows' FILETIME epoch, convert as libuv converts them for Node.
#pragma once

#include <chrono>
#include <filesystem>

namespace lancade::http {

#ifdef _MSVC_STL_VERSION
/// How long before 1970 MSVC's file times count from: 1601, Windows' FILETIME epoch.
inline constexpr std::chrono::seconds kFileEpochBeforeUnix{11'644'473'600};
#endif

/**
 * @brief A file's time on the system clock.
 * @param time The file's time, such as from `std::filesystem::last_write_time`.
 * @return It, to the millisecond below.
 */
[[nodiscard]] inline std::chrono::sys_time<std::chrono::milliseconds> file_time_to_sys(
    std::filesystem::file_time_type time) {
#ifdef _MSVC_STL_VERSION
  return std::chrono::floor<std::chrono::milliseconds>(
      std::chrono::sys_time<std::filesystem::file_time_type::duration>(time.time_since_epoch() -
                                                                       kFileEpochBeforeUnix));
#else
  return std::chrono::floor<std::chrono::milliseconds>(std::chrono::file_clock::to_sys(time));
#endif
}

/**
 * @brief A system clock time as a file's time, such as for `std::filesystem::last_write_time`.
 * @param time The time.
 * @return It, as a file's time.
 */
[[nodiscard]] inline std::filesystem::file_time_type sys_to_file_time(
    std::chrono::sys_time<std::chrono::milliseconds> time) {
#ifdef _MSVC_STL_VERSION
  return std::filesystem::file_time_type(time.time_since_epoch() + kFileEpochBeforeUnix);
#else
  return std::chrono::file_clock::from_sys(time);
#endif
}

}  // namespace lancade::http
