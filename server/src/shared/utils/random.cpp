#include "shared/utils/random.hpp"

#include <array>
#include <cstdint>
#include <random>
#include <span>

#include "shared/utils/secure-random.hpp"

namespace lancade {
namespace {

/**
 * @brief A seed from the operating system's secure source.
 * @return It.
 */
std::uint64_t secure_seed() {
  std::array<std::uint8_t, sizeof(std::uint64_t)> bytes{};
  fill_secure_random(bytes);
  std::uint64_t seed = 0;
  for (const std::uint8_t byte : bytes) {
    seed = (seed << 8U) | byte;
  }
  return seed;
}

}  // namespace

RealRandom::RealRandom() : engine_(secure_seed()) {}

double RealRandom::next() {
  // The top 53 bits, the precision of a double, scaled into [0, 1).
  return static_cast<double>(engine_() >> 11U) * 0x1.0p-53;
}

}  // namespace lancade
