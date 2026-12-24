#include "shared/stores/categories.hpp"

#include <nlohmann/json.hpp>
#include <string>
#include <vector>

#include "shared/stores/built-in-categories.hpp"

namespace lancade {

const std::vector<std::string>& built_in_categories() {
  static const auto categories =
      nlohmann::json::parse(kBuiltInCategoriesJson).get<std::vector<std::string>>();
  return categories;
}

}  // namespace lancade
