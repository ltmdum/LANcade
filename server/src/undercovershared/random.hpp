// The random picks the Undercover games make, built on `Random::next()` as Node's are on
// `Math.random`.
#pragma once

#include <cstddef>
#include <utility>
#include <vector>

#include "shared/utils/random.hpp"

namespace lancade {

/**
 * @brief Shuffles a list with the Fisher-Yates algorithm, drawing as Node's `shuffle` does.
 * @param items The list.
 * @param random Where the random numbers come from.
 * @return The list, shuffled.
 */
template <typename T>
[[nodiscard]] std::vector<T> shuffle(std::vector<T> items, Random& random) {
  for (std::size_t i = items.size(); i > 1; --i) {
    const auto j = static_cast<std::size_t>(random.next() * static_cast<double>(i));
    std::swap(items[i - 1], items[j]);
  }
  return items;
}

}  // namespace lancade
