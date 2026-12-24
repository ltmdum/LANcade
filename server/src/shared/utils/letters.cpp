#include "shared/utils/letters.hpp"

#include <cstddef>
#include <string>
#include <string_view>

#include "shared/utils/random.hpp"

namespace lancade {

std::string random_letter(Random& random) {
  constexpr std::string_view kAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const auto index =
      static_cast<std::size_t>(random.next() * static_cast<double>(kAlphabet.size()));
  // Braces would make a string of the count and the letter.
  std::string letter(1, kAlphabet.at(index));
  return letter;
}

}  // namespace lancade
