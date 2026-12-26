#include "shared/stores/category-manager.hpp"

#include <algorithm>
#include <cstddef>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "shared/api.hpp"
#include "shared/types.hpp"
#include "shared/utils/js-string.hpp"
#include "shared/utils/random.hpp"

namespace lancade {
namespace {

/**
 * @brief A refusal.
 * @param reason Why.
 * @return It.
 */
CategoryReply refused(std::string reason) {
  return {.ok = false, .reason = std::move(reason), .category = std::nullopt};
}

}  // namespace

std::optional<CategoryReply> add_custom_category(std::vector<std::string>& categories,
                                                 const CategoryManagerOptions& options,
                                                 const std::string& name) {
  if (!options.can_change()) {
    return refused("round_active");
  }
  std::string trimmed(js_trim(name));
  if (trimmed.empty()) {
    return refused("empty_name");
  }
  if (std::ranges::find(categories, trimmed) != categories.end()) {
    return refused("duplicate");
  }
  categories.push_back(std::move(trimmed));
  return std::nullopt;
}

CategoryManager::CategoryManager(std::vector<std::string>& categories, Random& random,
                                 CategoryManagerOptions options)
    : categories_(&categories),
      random_(&random),
      options_(std::move(options)),
      selected_category_(categories.empty() ? "General" : categories.front()) {}

CategoryManager::CategoryManager(Random& random, CategoryManagerOptions options)
    : categories_(&own_categories_),
      random_(&random),
      options_(std::move(options)),
      selected_category_("General") {}

CategorySettings CategoryManager::get_settings() const {
  return {.categories = *categories_, .selected_category = selected_category_};
}

std::vector<std::string> CategoryManager::get_selected_categories() const {
  return {selected_category_};
}

CategoryReply CategoryManager::add_category(const std::string& name) {
  if (auto refusal = add_custom_category(*categories_, options_, name)) {
    return *refusal;
  }
  return set_selected(categories_->back());
}

std::optional<CategoryReply> CategoryManager::select_category(const std::string& category) {
  if (std::ranges::find(*categories_, category) == categories_->end()) {
    return refused("unknown_category");
  }
  if (!options_.can_change()) {
    return refused("round_active");
  }
  return set_selected(category);
}

std::optional<CategoryReply> CategoryManager::select_random_category() {
  if (!options_.can_change()) {
    return refused("round_active");
  }
  if (categories_->empty()) {
    return CategoryReply{};
  }
  const auto index =
      static_cast<std::size_t>(random_->next() * static_cast<double>(categories_->size()));
  return set_selected(categories_->at(index));
}

std::optional<CategoriesReply> CategoryManager::select_categories(
    const std::vector<std::string>& /*categories*/) {
  return std::nullopt;
}

std::optional<CategoriesReply> CategoryManager::select_random_categories(
    std::optional<double> /*count*/) {
  return std::nullopt;
}

CategoryReply CategoryManager::set_selected(std::string next) {
  selected_category_ = std::move(next);
  options_.on_change();
  return {.ok = true, .reason = std::nullopt, .category = selected_category_};
}

}  // namespace lancade
