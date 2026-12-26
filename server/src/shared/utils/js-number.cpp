#include "shared/utils/js-number.hpp"

#include <cmath>
#include <cstdint>
#include <nlohmann/json.hpp>

#include "shared/utils/json-object.hpp"

namespace lancade {

nlohmann::ordered_json js_number(double value) {
  if (std::trunc(value) == value && std::abs(value) <= static_cast<double>(kMaxSafeInteger)) {
    return static_cast<std::int64_t>(value);
  }
  return value;
}

}  // namespace lancade
