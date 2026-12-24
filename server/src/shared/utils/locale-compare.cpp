#include "shared/utils/locale-compare.hpp"

#include <cstddef>
#include <optional>
#include <string_view>

namespace lancade {
namespace {

/// The ASCII characters ICU's root collation doesn't ignore, in its order. An upper-case letter
/// sorts with its lower-case one.
constexpr std::string_view kOrder =
    "\t\n\v\f\r _-,;:!?.'\"()[]{}@*/\\&#%`^+<=>|~$0123456789abcdefghijklmnopqrstuvwxyz";

/// Where characters past ASCII start: after every ASCII character, by byte, so by code point.
constexpr int kPastAscii = 0x100;

/// What ICU compares a character by.
struct Weight {
  /// Its place, case aside.
  int primary = 0;
  /// Whether it is an upper-case letter, which sorts after its lower-case one.
  bool upper = false;
};

/**
 * @brief A byte's weight.
 * @param byte The byte.
 * @return Its weight, or nullopt for a control character, which ICU ignores.
 */
std::optional<Weight> weight_of(char byte) {
  const auto code = static_cast<unsigned char>(byte);
  if (code >= 0x80) {
    return Weight{.primary = kPastAscii + code};
  }
  const bool upper = byte >= 'A' && byte <= 'Z';
  const char lower = upper ? static_cast<char>(byte - 'A' + 'a') : byte;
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
   * @param text The text.
   */
  explicit Weights(std::string_view text) : text_(text) {}

  /**
   * @brief The next weight.
   * @return It, or nullopt at the end of the text.
   */
  std::optional<Weight> next() {
    while (at_ < text_.size()) {
      if (const auto weight = weight_of(text_[at_++])) {
        return weight;
      }
    }
    return std::nullopt;
  }

 private:
  std::string_view text_;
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

}  // namespace

int locale_compare(std::string_view a, std::string_view b) {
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

}  // namespace lancade
