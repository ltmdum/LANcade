#include "server/random-key.hpp"

#include <cstddef>
#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

#include "shared/utils/secure-random.hpp"

namespace lancade {
namespace {

/// The characters a key is made of: 32, so each random byte picks one without bias.
constexpr std::string_view kKeyChars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

}  // namespace

std::string random_key(std::size_t length) {
  std::vector<std::uint8_t> bytes(length);
  fill_secure_random(bytes);
  std::string key;
  key.reserve(length);
  for (const std::uint8_t byte : bytes) {
    key += kKeyChars[byte % kKeyChars.size()];
  }
  return key;
}

}  // namespace lancade
