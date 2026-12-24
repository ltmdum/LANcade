// A game's replies, as the routes send them.
#include "shared/api.hpp"

#include <catch2/catch_test_macros.hpp>
#include <nlohmann/json.hpp>
#include <string>
#include <vector>

namespace lancade {
namespace {

/**
 * @brief The JSON text a reply becomes.
 * @param reply The reply.
 * @return Its JSON, compact.
 */
template <typename Reply>
std::string json_of(const Reply& reply) {
  return nlohmann::ordered_json(reply).dump();
}

TEST_CASE("A game's replies become JSON as Node sends them, a refusal with its reason") {
  CHECK(json_of(GameReply{}) == R"({"ok":true})");
  CHECK(json_of(GameReply{.ok = false, .reason = "not_supported"}) ==
        R"({"ok":false,"reason":"not_supported"})");
  CHECK(json_of(WordReply{.accepted = true}) == R"({"ok":true,"accepted":true})");
  CHECK(json_of(WordReply{.ok = false,
                          .reason = "duplicate",
                          .blocked_by_name = "Ada",
                          .blocked_word = "cat",
                          .blocked_category = "Animals"}) ==
        R"({"ok":false,"reason":"duplicate","blockedByName":"Ada","blockedWord":"cat",)"
        R"("blockedCategory":"Animals"})");
  CHECK(json_of(CategoryReply{.category = "Animals"}) == R"({"ok":true,"category":"Animals"})");
  CHECK(json_of(CategoriesReply{.categories = std::vector<std::string>{"Animals", "Food"}}) ==
        R"({"ok":true,"categories":["Animals","Food"]})");
  CHECK(json_of(CategoriesReply{.ok = false, .reason = "empty"}) ==
        R"({"ok":false,"reason":"empty"})");
}

}  // namespace
}  // namespace lancade
