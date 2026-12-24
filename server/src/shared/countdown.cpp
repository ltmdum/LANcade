#include "shared/countdown.hpp"

#include <nlohmann/json.hpp>

#include "shared/utils/json-object.hpp"

namespace lancade {

void to_json(nlohmann::ordered_json& json, const StartPending& pending) {
  json = json_object({{"startedAt", pending.started_at}, {"startsAt", pending.starts_at}});
}

}  // namespace lancade
