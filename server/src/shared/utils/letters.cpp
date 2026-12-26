#include "shared/utils/letters.hpp"

#include <cstddef>
#include <string>

#include "shared/utils/random.hpp"

namespace lancade {

std::string random_letter(Random& random) {
  const auto index =
      static_cast<std::size_t>(random.next() * static_cast<double>(kAlphabet.size()));
  // Braces would make a string of the count and the letter.
  std::string letter(1, kAlphabet.at(index));
  return letter;
}

}  // namespace lancade
