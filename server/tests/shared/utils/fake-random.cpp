#include "shared/utils/fake-random.hpp"

#include <algorithm>
#include <utility>
#include <vector>

namespace lancade::testing {

FakeRandom::FakeRandom(std::vector<double> numbers) : numbers_(std::move(numbers)) {}

double FakeRandom::next() {
  const double number = numbers_.at(next_);
  next_ = std::min(next_ + 1, numbers_.size() - 1);
  return number;
}

}  // namespace lancade::testing
