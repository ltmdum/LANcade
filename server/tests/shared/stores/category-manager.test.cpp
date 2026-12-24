// Choosing the categories a category game plays.
#include "shared/stores/category-manager.hpp"

#include <catch2/catch_test_macros.hpp>
#include <nlohmann/json.hpp>
#include <string>
#include <vector>

#include "shared/api.hpp"
#include "shared/types.hpp"
#include "shared/utils/fake-random.hpp"

namespace lancade {
namespace {

TEST_CASE("With no categories offered, a manager has General chosen and chooses none at random") {
  std::vector<std::string> none;
  testing::FakeRandom random({0.5});
  CategoryManager manager(none, random, {.on_change = [] {}, .can_change = [] { return true; }});

  const auto chosen = manager.select_random_category();

  CHECK(nlohmann::ordered_json(manager.get_settings()) ==
        nlohmann::ordered_json{{"categories", nlohmann::ordered_json::array()},
                               {"selectedCategory", "General"}});
  CHECK((chosen && nlohmann::ordered_json(*chosen) == nlohmann::ordered_json{{"ok", true}}));
}

TEST_CASE("A custom category is trimmed, and refused when empty, offered already or mid-round") {
  std::vector<std::string> categories{"Animals"};
  testing::FakeRandom random({0.5});
  bool round_active = false;
  CategoryManager manager(
      categories, random,
      {.on_change = [] {}, .can_change = [&round_active] { return !round_active; }});
  const auto reply = [](const CategoryReply& added) { return nlohmann::ordered_json(added); };
  const auto refusal = [](const char* reason) {
    return nlohmann::ordered_json{{"ok", false}, {"reason", reason}};
  };

  CHECK(reply(manager.add_category(" Snacks ")) ==
        nlohmann::ordered_json{{"ok", true}, {"category", "Snacks"}});
  CHECK(reply(manager.add_category(" ")) == refusal("empty_name"));
  CHECK(reply(manager.add_category("Animals")) == refusal("duplicate"));
  round_active = true;
  CHECK(reply(manager.add_category("Volcanoes")) == refusal("round_active"));
  CHECK(categories == std::vector<std::string>{"Animals", "Snacks"});
}

}  // namespace
}  // namespace lancade
