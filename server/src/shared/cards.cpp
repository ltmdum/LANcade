#include "shared/cards.hpp"

#include <nlohmann/json.hpp>

#include "shared/utils/json-object.hpp"

namespace lancade {

void to_json(nlohmann::ordered_json& json, const Card& card) {
  json = json_object({{"suit", card.suit}, {"rank", card.rank}, {"value", card.value}});
}

}  // namespace lancade
