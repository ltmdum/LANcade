#include "shared/stores/categories.hpp"

#include <string>
#include <vector>

#include "shared/stores/built-in-categories.hpp"
#include "shared/utils/json-object.hpp"

namespace lancade {

const std::vector<std::string>& built_in_categories() {
  static const auto categories = parse_text_list(kBuiltInCategoriesJson);
  return categories;
}

}  // namespace lancade
