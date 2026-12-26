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

/**
 * @brief Picks an item at random, as far into the list as the random number is from 0 to 1.
 * @param items The list, which is never empty.
 * @param random Where the random number comes from.
 * @return The item.
 */
template <typename T>
[[nodiscard]] const T& pick_random(const std::vector<T>& items, Random& random) {
  return items.at(static_cast<std::size_t>(random.next() * static_cast<double>(items.size())));
}

}  // namespace lancade
