// Where games get their random numbers: the real source, or a test's stub.
#pragma once

#include <cstdint>
#include <random>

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

}  // namespace lancade
