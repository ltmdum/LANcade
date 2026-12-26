#include "shared/api.hpp"

#include <nlohmann/json.hpp>
#include <optional>

#include "shared/types.hpp"
#include "shared/utils/json-object.hpp"

namespace lancade {

NLOHMANN_JSON_SERIALIZE_ENUM(UndercoverRole, {{UndercoverRole::undercover, "undercover"},
                                              {UndercoverRole::civilian, "civilian"}})

void to_json(nlohmann::ordered_json& json, const GameReply& reply) {
  json = json_object({{"ok", reply.ok}, {"reason", reply.reason}});
}

void to_json(nlohmann::ordered_json& json, const WordReply& reply) {
  json = json_object({{"ok", reply.ok},
                      {"reason", reply.reason},
                      {"role", reply.role},
                      {"result", reply.result},
                      {"accepted", reply.accepted ? std::optional(true) : std::nullopt},
                      {"blockedByName", reply.blocked_by_name},
                      {"blockedWord", reply.blocked_word},
                      {"blockedCategory", reply.blocked_category}});
}

void to_json(nlohmann::ordered_json& json, const CategoryReply& reply) {
  json = json_object({{"ok", reply.ok}, {"reason", reply.reason}, {"category", reply.category}});
}

void to_json(nlohmann::ordered_json& json, const CategoriesReply& reply) {
  json =
      json_object({{"ok", reply.ok}, {"reason", reply.reason}, {"categories", reply.categories}});
}

}  // namespace lancade
