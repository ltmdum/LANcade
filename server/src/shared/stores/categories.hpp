// The categories the category games offer.
#pragma once

#include <string>
#include <vector>

namespace lancade {

/**
 * @brief The built-in categories, from data/categories.json. A session's list starts as these,
 * and the custom categories added during it follow (`Session::categories`).
 * @return Them, in the file's order. They last as long as the program.
 */
[[nodiscard]] const std::vector<std::string>& built_in_categories();

}  // namespace lancade
