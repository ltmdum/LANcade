// Whether a list holds a value, as C++23's `std::ranges::contains` will say.
#pragma once

#include <algorithm>
#include <ranges>

namespace lancade {

/**
 * @brief Whether a list holds a value, as JavaScript's `includes` or `Set.has`.
 * @param list The list, such as a vector of player IDs.
 * @param value The value, of any type the list's items compare with.
 * @return True when it does.
 */
template <std::ranges::input_range List, typename Value>
[[nodiscard]] bool contains(const List& list, const Value& value) {
  return std::ranges::find(list, value) != std::ranges::end(list);
}

}  // namespace lancade
