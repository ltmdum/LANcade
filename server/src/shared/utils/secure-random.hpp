// The operating system's secure random source, where access keys and game seeds come from.
#pragma once

#include <cstdint>
#include <span>

namespace lancade {

/**
 * @brief Fills bytes from the operating system's secure random source: `getrandom` on Linux,
 * `arc4random_buf` on Android, iOS and macOS, `esp_fill_random` on the chip and
 * `BCryptGenRandom` on Windows.
 * @param bytes Where to write.
 * @throws std::system_error When the source fails, which the platforms say never happens.
 */
void fill_secure_random(std::span<std::uint8_t> bytes);

}  // namespace lancade
