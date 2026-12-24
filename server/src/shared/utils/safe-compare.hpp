// Comparing secrets, such as access keys, without the time taken giving them away.
#pragma once

#include <string_view>

namespace lancade {

/**
 * @brief Compares text in constant time, so the time taken doesn't say how much of it matched.
 * Text of another length doesn't match, at once: fine where the length isn't secret, as for
 * fixed-length keys.
 * @param a Some text.
 * @param b Other text.
 * @return True when they are the same.
 */
[[nodiscard]] bool safe_compare(std::string_view a, std::string_view b);

}  // namespace lancade
