// The access keys in the invite links.
#pragma once

#include <cstddef>
#include <string>

namespace lancade {

/**
 * @brief Makes a random access key for an invite link, from the operating system's secure
 * random source.
 * @param length How many characters.
 * @return The key: capital letters and digits, leaving out `I`, `O`, `0` and `1`.
 */
[[nodiscard]] std::string random_key(std::size_t length);

}  // namespace lancade
