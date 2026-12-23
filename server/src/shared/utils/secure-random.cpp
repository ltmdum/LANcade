#include "shared/utils/secure-random.hpp"

#include <cstdint>
#include <span>
#include <system_error>

#if defined(ESP_PLATFORM)
#include <esp_random.h>
#elif defined(__APPLE__) || defined(__ANDROID__) || defined(__FreeBSD__) || defined(__OpenBSD__)
#include <cstdlib>
#elif defined(_WIN32)
// clang-format off: windows.h must come first.
#include <windows.h>
#include <bcrypt.h>
// clang-format on
#else
#include <sys/random.h>

#include <cerrno>
#endif

namespace lancade {

void fill_secure_random(std::span<std::uint8_t> bytes) {
#if defined(ESP_PLATFORM)
  esp_fill_random(bytes.data(), bytes.size());
#elif defined(__APPLE__) || defined(__ANDROID__) || defined(__FreeBSD__) || defined(__OpenBSD__)
  arc4random_buf(bytes.data(), bytes.size());
#elif defined(_WIN32)
  if (BCryptGenRandom(nullptr, bytes.data(), static_cast<ULONG>(bytes.size()),
                      BCRYPT_USE_SYSTEM_PREFERRED_RNG) != 0) {
    throw std::system_error(std::make_error_code(std::errc::io_error), "BCryptGenRandom");
  }
#else
  while (!bytes.empty()) {
    const auto got = getrandom(bytes.data(), bytes.size(), 0);
    if (got < 0 && errno != EINTR) {
      throw std::system_error(errno, std::generic_category(), "getrandom");
    }
    bytes = bytes.subspan(got < 0 ? 0 : static_cast<std::size_t>(got));
  }
#endif
}

}  // namespace lancade
