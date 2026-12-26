// Choosing the several categories a Multicat round plays.
#pragma once

#include <cstddef>
#include <optional>
#include <string>
#include <vector>

#include "shared/api.hpp"
#include "shared/stores/category-manager.hpp"
#include "shared/types.hpp"
#include "shared/utils/random.hpp"

namespace lancade {

/// Chooses several categories from a list it shares: `createMultiCategoryManager`. It starts on
/// the list's first few.
class MultiCategoryManager final : public AnyCategoryManager {
 public:
  /**
   * @brief A manager choosing the list's first `default_count` categories.
   * @param categories The categories offered, to which custom ones are added: the session's,
   * which always hold the built-in ones, none twice. It must outlive the manager.
   * @param random Where random choices come from. It must outlive the manager.
   * @param options What to call on a change, and whether one is allowed.
   * @param default_count How many to choose at first, and at random when nothing is chosen and
   * no count is given; at least one.
   */
  MultiCategoryManager(std::vector<std::string>& categories, Random& random,
                       CategoryManagerOptions options, std::size_t default_count);

  /// @copydoc AnyCategoryManager::get_settings
  /// The mode is `multi`, and the first chosen counts as the one chosen, if any.
  [[nodiscard]] CategorySettings get_settings() const override;

  /// @copydoc AnyCategoryManager::get_selected_categories
  [[nodiscard]] std::vector<std::string> get_selected_categories() const override;

  /// @copydoc AnyCategoryManager::add_category
  /// It joins the categories chosen.
  CategoryReply add_category(const std::string& name) override;

  /// @copydoc AnyCategoryManager::select_category
  /// Nullopt: it chooses several.
  std::optional<CategoryReply> select_category(const std::string& category) override;

  /// @copydoc AnyCategoryManager::select_random_category
  /// Nullopt: it chooses several.
  std::optional<CategoryReply> select_random_category() override;

  /// @copydoc AnyCategoryManager::select_categories
  /// Keeps those offered, each once, in the order given. Refuses any during a round
  /// (`round_active`), then a choice with none offered (`empty`).
  std::optional<CategoriesReply> select_categories(
      const std::vector<std::string>& categories) override;

  /// @copydoc AnyCategoryManager::select_random_categories
  /// Different ones, as many as a count above 0 asks (its whole part, at most every category);
  /// without one, as many as are chosen, or the default count when none are. Refuses during a
  /// round (`round_active`). The list always holds the built-in categories, so Node's `empty`
  /// refusal for a list with none is left out.
  std::optional<CategoriesReply> select_random_categories(std::optional<double> count) override;

 private:
  /**
   * @brief Chooses categories and says so.
   * @param next The categories.
   * @return The categories, chosen.
   */
  CategoriesReply set_selected(std::vector<std::string> next);

  std::vector<std::string>* categories_;
  Random* random_;
  CategoryManagerOptions options_;
  std::size_t default_count_;
  std::vector<std::string> selected_categories_;
};

}  // namespace lancade
