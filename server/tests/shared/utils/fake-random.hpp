// A random source whose numbers a test chooses.
#pragma once

#include <cstddef>
#include <vector>

#include "shared/utils/random.hpp"

namespace lancade::testing {

/// A random source that gives the numbers a test chooses, in order, then the last one forever:
/// what `vi.spyOn(Math, 'random')` does in Node's tests.
class FakeRandom final : public Random {
 public:
  /**
   * @brief A source of chosen numbers.
   * @param numbers Each from 0 up to 1; at least one.
   */
  explicit FakeRandom(std::vector<double> numbers);

  /// @copydoc Random::next
  double next() override;

 private:
  std::vector<double> numbers_;
  std::size_t next_ = 0;
};

}  // namespace lancade::testing
