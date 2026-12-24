#include "shared/utils/locale-compare.hpp"

#include <utf8proc.h>

#include <algorithm>
#include <cstddef>
#include <iterator>
#include <optional>
#include <span>
#include <string_view>
#include <vector>

namespace lancade {
namespace {

/// The ASCII characters ICU's root collation doesn't ignore, in its order. An upper-case letter
/// sorts with its lower-case one.
constexpr std::string_view kOrder =
    "\t\n\v\f\r _-,;:!?.'\"()[]{}@*/\\&#%`^+<=>|~$0123456789abcdefghijklmnopqrstuvwxyz";

/// Where characters past ASCII start: after every ASCII character, by code point.
constexpr int kPastAscii = 0x100;

/// What text is first compared by: compatibility characters as their plain forms (ﬁ as fi),
/// without accents or the characters Unicode says to ignore (such as a soft hyphen), case folded
/// (ß as ss).
constexpr unsigned kLetters = UTF8PROC_STABLE | UTF8PROC_COMPAT | UTF8PROC_DECOMPOSE |
                              UTF8PROC_IGNORE | UTF8PROC_STRIPMARK | UTF8PROC_CASEFOLD;

/// What breaks ties: each accent after its letter, without the characters Unicode says to ignore.
constexpr unsigned kAccents = UTF8PROC_STABLE | UTF8PROC_DECOMPOSE | UTF8PROC_IGNORE;

/// What ICU compares a character by.
struct Weight {
  /// Its place, case aside.
  int primary = 0;
  /// Whether it is an upper-case letter, which sorts after its lower-case one.
  bool upper = false;
};

/**
 * @brief Text's characters, transformed by utf8proc.
 * @param text The text, UTF-8.
 * @param options How utf8proc transforms it.
 * @return Their code points, or, for text that isn't UTF-8, its bytes.
 */
std::vector<utf8proc_int32_t> code_points(std::string_view text, unsigned options) {
  // NOLINTNEXTLINE(cppcoreguidelines-pro-type-reinterpret-cast): utf8proc reads bytes.
  const auto* bytes = reinterpret_cast<const utf8proc_uint8_t*>(text.data());
  const auto length = static_cast<utf8proc_ssize_t>(text.size());
  const utf8proc_ssize_t needed = utf8proc_decompose(bytes, length, nullptr, 0, options);
  std::vector<utf8proc_int32_t> found;
  if (needed < 0) {
    std::ranges::transform(text, std::back_inserter(found),
                           [](char byte) { return static_cast<unsigned char>(byte); });
    return found;
  }
  found.resize(static_cast<std::size_t>(needed));
  utf8proc_decompose(bytes, length, found.data(), needed, options);
  return found;
}

/**
 * @brief A character's weight.
 * @param code The character's code point.
 * @return Its weight, or nullopt for a control character, which ICU ignores.
 */
std::optional<Weight> weight_of(utf8proc_int32_t code) {
  if (code >= 0x80) {
    return Weight{.primary = kPastAscii + code};
  }
  const bool upper = code >= 'A' && code <= 'Z';
  const auto lower = static_cast<char>(upper ? code - 'A' + 'a' : code);
  const std::size_t place = kOrder.find(lower);
  if (place == std::string_view::npos) {
    return std::nullopt;
  }
  return Weight{.primary = static_cast<int>(place), .upper = upper};
}

/// Reads a text's weights in turn, skipping ignored characters.
class Weights {
 public:
  /**
   * @brief Reads a text.
   * @param codes Its code points, which must outlive this.
   */
  explicit Weights(std::span<const utf8proc_int32_t> codes) : codes_(codes) {}

  /**
   * @brief The next weight.
   * @return It, or nullopt at the end of the text.
   */
  std::optional<Weight> next() {
    while (at_ < codes_.size()) {
      if (const auto weight = weight_of(codes_[at_++])) {
        return weight;
      }
    }
    return std::nullopt;
  }

 private:
  std::span<const utf8proc_int32_t> codes_;
  std::size_t at_ = 0;
};

/**
 * @brief The sign of a difference.
 * @param difference The difference.
 * @return -1, 0 or 1.
 */
int sign(int difference) {
  if (difference > 0) {
    return 1;
  }
  return difference < 0 ? -1 : 0;
}

/**
 * @brief Compares two texts' characters by their weights; case breaks ties.
 * @param a Some text's code points.
 * @param b Other text's code points.
 * @return -1 when `a` sorts first, 1 when `b` does, 0 when neither does.
 */
int compare_weights(const std::vector<utf8proc_int32_t>& a,
                    const std::vector<utf8proc_int32_t>& b) {
  Weights left(a);
  Weights right(b);
  // The first case difference, used only when the texts are otherwise the same.
  int case_order = 0;
  while (true) {
    const auto first = left.next();
    const auto second = right.next();
    if (first && !second) {
      return 1;
    }
    if (!first) {
      return second ? -1 : case_order;
    }
    if (first->primary != second->primary) {
      return sign(first->primary - second->primary);
    }
    if (case_order == 0) {
      case_order = sign(static_cast<int>(first->upper) - static_cast<int>(second->upper));
    }
  }
}

}  // namespace

int locale_compare(std::string_view a, std::string_view b) {
  const int letters = compare_weights(code_points(a, kLetters), code_points(b, kLetters));
  return letters != 0 ? letters
                      : compare_weights(code_points(a, kAccents), code_points(b, kAccents));
}

}  // namespace lancade
