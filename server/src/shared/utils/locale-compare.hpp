// Comparing names as Node's `localeCompare` does, for sorting players.
#pragma once

#include <string_view>

namespace lancade {

/**
 * @brief Compares text as JavaScript's `a.localeCompare(b)` does in Node (ICU's root collation),
 * for ASCII: control characters are ignored; then whitespace, punctuation and symbols in ICU's
 * order, digits and letters; case only breaks ties, lower case first. Characters past ASCII
 * sort after it, by code point, where ICU would sort an accented letter beside its base letter.
 * @param a Some text, UTF-8.
 * @param b Other text, UTF-8.
 * @return Less than 0 when `a` sorts first, more than 0 when `b` does, 0 when neither does.
 */
[[nodiscard]] int locale_compare(std::string_view a, std::string_view b);

}  // namespace lancade
