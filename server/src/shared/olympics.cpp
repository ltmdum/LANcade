#include "shared/olympics.hpp"

#include <nlohmann/json.hpp>

#include "shared/utils/json-object.hpp"

namespace lancade {

void to_json(nlohmann::ordered_json& json, const MedalCounts& counts) {
  json = json_object({{"gold", counts.gold},
                      {"silver", counts.silver},
                      {"bronze", counts.bronze},
                      {"total", counts.total}});
}

}  // namespace lancade
