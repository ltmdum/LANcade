#include "shared/utils/safe-compare.hpp"

#include <cstddef>
#include <string_view>

namespace lancade {

bool safe_compare(std::string_view a, std::string_view b) {
  if (a.size() != b.size()) {
    return false;
  }
  // Every byte is compared, whatever the first difference, as crypto.timingSafeEqual does.
  unsigned char difference = 0;
  for (std::size_t i = 0; i < a.size(); ++i) {
    difference |= static_cast<unsigned char>(a[i] ^ b[i]);
  }
  return difference == 0;
}

}  // namespace lancade
