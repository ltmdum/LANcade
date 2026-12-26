#include "categoryclashshared/stores/multi-category-manager.hpp"

#include <algorithm>
#include <cstddef>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "shared/api.hpp"
#include "shared/stores/category-manager.hpp"
#include "shared/types.hpp"
#include "shared/utils/random.hpp"

namespace lancade {
namespace {

/**
 * @brief A refusal.
 * @param reason Why.
 * @return It.
 */
CategoriesReply refused(std::string reason) {
  return {.ok = false, .reason = std::move(reason), .categories = std::nullopt};
}

/**
 * @brief Whether a list holds a value.
 * @param list The list.
 * @param value The value.
 * @return True when it does.
 */
bool contains(const std::vector<std::string>& list, const std::string& value) {
  return std::ranges::find(list, value) != list.end();
}

}  // namespace

MultiCategoryManager::MultiCategoryManager(std::vector<std::string>& categories, Random& random,
                                           CategoryManagerOptions options,
                                           std::size_t default_count)
    : categories_(&categories),
      random_(&random),
      options_(std::move(options)),
      default_count_(default_count),
      selected_categories_(categories.begin(),
                           categories.begin() + static_cast<std::ptrdiff_t>(
                                                    std::min(default_count, categories.size()))) {}

CategorySettings MultiCategoryManager::get_settings() const {
  return {.categories = *categories_,
          .selected_category = selected_categories_.empty() ? "" : selected_categories_.front(),
          .selected_categories = selected_categories_,
          .category_mode = CategoryMode::multi};
}

std::vector<std::string> MultiCategoryManager::get_selected_categories() const {
  return selected_categories_;
}

CategoryReply MultiCategoryManager::add_category(const std::string& name) {
  if (auto refusal = add_custom_category(*categories_, options_, name)) {
    return *refusal;
  }
  selected_categories_.push_back(categories_->back());
  options_.on_change();
  return {.ok = true, .reason = std::nullopt, .category = categories_->back()};
}

std::optional<CategoryReply> MultiCategoryManager::select_category(
    const std::string& /*category*/) {
  return std::nullopt;
}

std::optional<CategoryReply> MultiCategoryManager::select_random_category() { return std::nullopt; }

std::optional<CategoriesReply> MultiCategoryManager::select_categories(
    const std::vector<std::string>& categories) {
  if (!options_.can_change()) {
    return refused("round_active");
  }
  std::vector<std::string> offered;
  for (const std::string& category : categories) {
    if (contains(*categories_, category) && !contains(offered, category)) {
      offered.push_back(category);
    }
  }
  if (offered.empty()) {
    return refused("empty");
  }
  return set_selected(std::move(offered));
}

std::optional<CategoriesReply> MultiCategoryManager::select_random_categories(
    std::optional<double> count) {
  if (!options_.can_change()) {
    return refused("round_active");
  }
  const std::size_t chosen =
      selected_categories_.empty() ? default_count_ : selected_categories_.size();
  // JSON has no infinities, so a count is finite.
  const double target = count && *count > 0 ? *count : static_cast<double>(chosen);
  // Fisher-Yates, drawing as Node's `shuffle` does.
  std::vector<std::string> shuffled = *categories_;
  for (std::size_t i = shuffled.size(); i > 1; --i) {
    const auto j = static_cast<std::size_t>(random_->next() * static_cast<double>(i));
    std::swap(shuffled[i - 1], shuffled[j]);
  }
  shuffled.resize(static_cast<std::size_t>(std::min(target, static_cast<double>(shuffled.size()))));
  return set_selected(std::move(shuffled));
}

CategoriesReply MultiCategoryManager::set_selected(std::vector<std::string> next) {
  selected_categories_ = std::move(next);
  options_.on_change();
  return {.ok = true, .reason = std::nullopt, .categories = selected_categories_};
}

}  // namespace lancade
