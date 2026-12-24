// The operating system's secure random source, where access keys and game seeds come from.
#pragma once

#include <cstddef>
#include <cstdint>
#include <span>
#include <string>

namespace lancade {

/**
 * @brief Fills bytes from the operating system's secure random source: `getrandom` on Linux,
 * `arc4random_buf` on Android, iOS and macOS, `esp_fill_random` on the chip and
 * `BCryptGenRandom` on Windows.
 * @param bytes Where to write.
 * @throws std::system_error When the source fails, which the platforms say never happens.
 */
void fill_secure_random(std::span<std::uint8_t> bytes);

/**
 * @brief Random bytes from the secure source, as lowercase hex, like Node's
 * `crypto.randomBytes(count).toString('hex')`.
 * @param count How many bytes.
 * @return Twice as many hex digits.
 */
[[nodiscard]] std::string random_hex(std::size_t count);

}  // namespace lancade
