// Choosing the several categories a Multicat round plays: what the API suite doesn't reach.
#include "categoryclashshared/stores/multi-category-manager.hpp"

#include <catch2/catch_test_macros.hpp>
#include <optional>
#include <string>
#include <vector>

#include "shared/utils/fake-random.hpp"

namespace lancade {
namespace {

using Categories = std::vector<std::string>;

/// A manager of four categories, three chosen at first, drawing 0 every time: Node's shuffle
/// then deals A, B, C, D as B, C, D, A.
struct Manager {
  Categories categories{"A", "B", "C", "D"};
  testing::FakeRandom random{{0.0}};
  MultiCategoryManager manager{
      categories, random, {.on_change = [] {}, .can_change = [] { return true; }}, 3};
};

/**
 * @brief Picks categories at random.
 * @param manager The manager.
 * @param count How many the request asks for, if it gives a number.
 * @return The categories picked; none when refused.
 */
Categories pick(MultiCategoryManager& manager, std::optional<double> count) {
  const auto reply = manager.select_random_categories(count);
  return reply && reply->categories ? *reply->categories : Categories{};
}

TEST_CASE("A multi-category manager chooses no single category") {
  Manager chooser;

  CHECK_FALSE(chooser.manager.select_category("A").has_value());
  CHECK_FALSE(chooser.manager.select_random_category().has_value());
}

TEST_CASE(
    "Without a count above 0, random categories are as many as are chosen, or the default count "
    "when none are") {
  Manager chooser;

  CHECK(pick(chooser.manager, 0.5).empty());
  CHECK(chooser.manager.get_settings().selected_category.empty());
  CHECK(pick(chooser.manager, std::nullopt) == Categories{"B", "C", "D"});
  chooser.manager.select_categories({"A", "D"});
  CHECK(pick(chooser.manager, -1) == Categories{"B", "C"});
}

}  // namespace
}  // namespace lancade
