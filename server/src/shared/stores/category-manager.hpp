// Choosing the categories a category game plays.
#pragma once

#include <functional>
#include <optional>
#include <string>
#include <vector>

#include "shared/api.hpp"
#include "shared/types.hpp"
#include "shared/utils/random.hpp"

namespace lancade {

/// What a category manager is told by the game it serves (`CategoryManagerOptions`, but the
/// categories, which its constructor takes).
struct CategoryManagerOptions {
  /// Called after each change of choice, so the game sends everyone its new state.
  std::function<void()> on_change;
  /// Whether the game lets the choice change now: not during a round.
  std::function<bool()> can_change;
};

/// What a category game asks of its category manager, whichever kind it is: Node's
/// `CategoryManager | MultiCategoryManager`. A method one kind lacks gives nullopt, so the game
/// lacks it too, as Node's engine copies only the methods its manager has. Each kind says which
/// it lacks, so every method is pure.
class AnyCategoryManager {
 public:
  AnyCategoryManager() = default;
  AnyCategoryManager(const AnyCategoryManager&) = delete;
  AnyCategoryManager& operator=(const AnyCategoryManager&) = delete;
  AnyCategoryManager(AnyCategoryManager&&) = delete;
  AnyCategoryManager& operator=(AnyCategoryManager&&) = delete;
  virtual ~AnyCategoryManager() = default;

  /**
   * @brief The categories offered and chosen, for the game's state.
   * @return Them.
   */
  [[nodiscard]] virtual CategorySettings get_settings() const = 0;

  /**
   * @brief The categories chosen, which a round is played in.
   * @return Them, in order; one for a manager that chooses one.
   */
  [[nodiscard]] virtual std::vector<std::string> get_selected_categories() const = 0;

  /**
   * @brief Adds a custom category, which every category game offers for the rest of the session,
   * and chooses it.
   * @param name The category, checked and trimmed by the route.
   * @return The category, or `round_active`, `empty_name` or `duplicate`.
   */
  virtual CategoryReply add_category(const std::string& name) = 0;

  /**
   * @brief Chooses one category.
   * @param category The category.
   * @return The category or why not, or nullopt for a manager that chooses several.
   */
  virtual std::optional<CategoryReply> select_category(const std::string& category) = 0;

  /**
   * @brief Chooses one category at random.
   * @return The category or why not, or nullopt for a manager that chooses several.
   */
  virtual std::optional<CategoryReply> select_random_category() = 0;

  /**
   * @brief Chooses several categories.
   * @param categories The categories.
   * @return The categories or why not, or nullopt for a manager that chooses one.
   */
  virtual std::optional<CategoriesReply> select_categories(
      const std::vector<std::string>& categories) = 0;

  /**
   * @brief Chooses several categories at random.
   * @param count How many, when the request gives a number.
   * @return The categories or why not, or nullopt for a manager that chooses one.
   */
  virtual std::optional<CategoriesReply> select_random_categories(std::optional<double> count) = 0;
};

/**
 * @brief Adds a custom category to the list every category game offers, for a manager to choose:
 * the part of `addCategory` both kinds of manager share.
 * @param categories The categories offered.
 * @param options Whether the game lets the choice change now.
 * @param name The category.
 * @return `round_active`, `empty_name` or `duplicate`, or nullopt once the category, trimmed, is
 * the list's last.
 */
std::optional<CategoryReply> add_custom_category(std::vector<std::string>& categories,
                                                 const CategoryManagerOptions& options,
                                                 const std::string& name);

/// Chooses one category from a list it shares, or one of its own: `createCategoryManager`. It
/// starts on the list's first, or `General` for an empty list.
class CategoryManager final : public AnyCategoryManager {
 public:
  /**
   * @brief A manager choosing the list's first category.
   * @param categories The categories offered, to which custom ones are added: the session's, for
   * a game offering them. It must outlive the manager.
   * @param random Where random choices come from. It must outlive the manager.
   * @param options What to call on a change, and whether one is allowed.
   */
  CategoryManager(std::vector<std::string>& categories, Random& random,
                  CategoryManagerOptions options);

  /**
   * @brief A manager on a list of its own, which starts empty, choosing `General`: Node's
   * `createCategoryManager({ categories: [] })`, for a game offering no categories. A custom
   * category added to it stays in its list.
   * @param random Where random choices come from. It must outlive the manager.
   * @param options What to call on a change, and whether one is allowed.
   */
  CategoryManager(Random& random, CategoryManagerOptions options);

  /// @copydoc AnyCategoryManager::get_settings
  [[nodiscard]] CategorySettings get_settings() const override;

  /// @copydoc AnyCategoryManager::get_selected_categories
  [[nodiscard]] std::vector<std::string> get_selected_categories() const override;

  /// @copydoc AnyCategoryManager::add_category
  CategoryReply add_category(const std::string& name) override;

  /// @copydoc AnyCategoryManager::select_category
  /// Refuses one not offered (`unknown_category`), then any during a round (`round_active`).
  std::optional<CategoryReply> select_category(const std::string& category) override;

  /// @copydoc AnyCategoryManager::select_random_category
  /// Refuses during a round (`round_active`). With no categories offered, it chooses none and
  /// keeps the choice.
  std::optional<CategoryReply> select_random_category() override;

  /// @copydoc AnyCategoryManager::select_categories
  /// Nullopt: it chooses one.
  std::optional<CategoriesReply> select_categories(
      const std::vector<std::string>& categories) override;

  /// @copydoc AnyCategoryManager::select_random_categories
  /// Nullopt: it chooses one.
  std::optional<CategoriesReply> select_random_categories(std::optional<double> count) override;

 private:
  /**
   * @brief Chooses a category and says so.
   * @param next The category.
   * @return The category, chosen.
   */
  CategoryReply set_selected(std::string next);

  /// The list of a manager on a list of its own; empty and unused otherwise.
  std::vector<std::string> own_categories_;
  std::vector<std::string>* categories_;
  Random* random_;
  CategoryManagerOptions options_;
  std::string selected_category_;
};

}  // namespace lancade
