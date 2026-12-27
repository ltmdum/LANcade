#include "shared/utils/letters.hpp"

#include <string>

#include "shared/utils/random.hpp"

namespace lancade {

std::string random_letter(Random& random) {
  // Braces would make a string of the count and the letter.
  std::string letter(1, pick_random(kAlphabet, random));
  return letter;
}

}  // namespace lancade
