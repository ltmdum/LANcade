// Comparing names as Node's `localeCompare` does, for sorting players.
#pragma once

#include <string_view>

namespace lancade {

/**
 * @brief Compares text as JavaScript's `a.localeCompare(b)` does in Node (ICU's root collation),
 * as closely as Unicode's decompositions allow. First by letters: an accented letter as its own
 * letter, a compatibility character as its plain form (ﬁ as fi), ß as ss, case aside; control
 * characters and those Unicode says to ignore (such as a soft hyphen) are ignored; whitespace,
 * punctuation and symbols come in ICU's order within ASCII, then digits and letters. Then accents
 * break ties, then case, lower case first.
 *
 * Unlike ICU, characters past ASCII that keep no plain form sort after ASCII by code point: other
 * scripts, punctuation and symbols past ASCII, and letters such as ø, æ, ł and þ, which ICU sorts
 * beside or after o, a, l and z. A letter past ASCII with no plain form sorts upper case first (Σ
 * before σ). Accents break ties by where they come, then by code point (ICU: é before è).
 * @param a Some text, UTF-8.
 * @param b Other text, UTF-8.
 * @return Less than 0 when `a` sorts first, more than 0 when `b` does, 0 when neither does.
 */
[[nodiscard]] int locale_compare(std::string_view a, std::string_view b);

}  // namespace lancade
