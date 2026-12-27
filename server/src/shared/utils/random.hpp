// Where games get their random numbers: the real source, or a test's stub.
#pragma once

#include <cstddef>
#include <cstdint>
#include <random>
#include <utility>
#include <vector>

namespace lancade {

/// Where games get random numbers, as `Math.random` gives them, so ported code and stubs carry
/// over unchanged. Game code builds every pick on `next()`, never on `std::shuffle` or the
/// `<random>` distributions, which give different results under libstdc++ and libc++.
class Random {
 public:
  Random() = default;
  Random(const Random&) = delete;
  Random& operator=(const Random&) = delete;
  Random(Random&&) = delete;
  Random& operator=(Random&&) = delete;
  virtual ~Random() = default;

  /**
   * @brief The next random number.
   * @return A number from 0 up to, but not including, 1.
   */
  virtual double next() = 0;
};

/// The real random source: a Mersenne Twister, which the standard fixes on every platform,
/// seeded from the operating system's secure source.
class RealRandom final : public Random {
 public:
  /// A source with a fresh seed.
  RealRandom();

  /// @copydoc Random::next
  double next() override;

 private:
  std::mt19937_64 engine_;
};

/**
 * @brief Shuffles a list in place, as Node's Fisher–Yates loops do: from the last item down, each
 * swaps with one at or before it, picked by `random`, so a stub gives the same order as in Node.
 * @param items The list.
 * @param random Where the random numbers come from.
 */
template <typename T>
void shuffle(std::vector<T>& items, Random& random) {
  for (std::size_t left = items.size(); left > 1; --left) {
    const auto pick = static_cast<std::size_t>(random.next() * static_cast<double>(left));
    std::swap(items[left - 1], items[pick]);
  }
}

/**
 * @brief Picks an item at random, as far into the list as the random number is from 0 to 1.
 * @param items The list, such as a vector or text, which is never empty.
 * @param random Where the random number comes from.
 * @return The item.
 */
template <typename List>
[[nodiscard]] const auto& pick_random(const List& items, Random& random) {
  return items.at(static_cast<std::size_t>(random.next() * static_cast<double>(items.size())));
}

}  // namespace lancade
