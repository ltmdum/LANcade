// Numbers as JavaScript writes them in JSON.
#pragma once

#include <nlohmann/json.hpp>

namespace lancade {

/**
 * @brief A number as JavaScript writes it: a whole number without a decimal point.
 * @param value The number.
 * @return Its JSON.
 */
[[nodiscard]] nlohmann::ordered_json js_number(double value);

}  // namespace lancade
