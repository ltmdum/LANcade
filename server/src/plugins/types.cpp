#include "plugins/types.hpp"

#include <chrono>
#include <cstdint>
#include <functional>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "shared/api.hpp"

namespace lancade {

GameContext::GameContext(Clock& clock, Random& random, PlayerStore& player_store, Session& session,
                         WordLists& word_lists, std::chrono::milliseconds client_grace,
                         std::function<void()> on_state_change)
    : clock_(&clock),
      random_(&random),
      player_store_(&player_store),
      session_(&session),
      word_lists_(&word_lists),
      client_grace_(client_grace),
      on_state_change_(std::move(on_state_change)) {}

Clock& GameContext::clock() const { return *clock_; }

Random& GameContext::random() const { return *random_; }

PlayerStore& GameContext::player_store() const { return *player_store_; }

Session& GameContext::session() const { return *session_; }

WordLists& GameContext::word_lists() const { return *word_lists_; }

std::chrono::milliseconds GameContext::client_grace() const { return client_grace_; }

void GameContext::on_state_change() const {
  if (on_state_change_) {
    on_state_change_();
  }
}

WordReply Game::submit_word(const std::string& /*player_id*/, const std::string& /*word*/,
                            const std::optional<std::string>& /*category*/) {
  return {.ok = false, .reason = "not_supported"};
}

GameReply Game::submit_votes(const std::string& /*player_id*/,
                             const nlohmann::ordered_json& /*votes*/) {
  return {.ok = false, .reason = "not_supported"};
}

std::optional<GameReply> Game::finish_round(const std::string& /*player_id*/,
                                            std::int64_t /*round_id*/) {
  return std::nullopt;
}

std::optional<CategoryReply> Game::select_category(const std::string& /*category*/) {
  return std::nullopt;
}

std::optional<CategoryReply> Game::select_random_category() { return std::nullopt; }

std::optional<CategoriesReply> Game::select_categories(
    const std::vector<std::string>& /*categories*/) {
  return std::nullopt;
}

std::optional<CategoriesReply> Game::select_random_categories(std::optional<double> /*count*/) {
  return std::nullopt;
}

std::optional<CategoryReply> Game::add_category(const std::string& /*category*/) {
  return std::nullopt;
}

std::optional<GameReply> Game::end_game() { return std::nullopt; }

std::optional<GameReply> Game::handle_action(const std::string& /*player_id*/,
                                             const nlohmann::ordered_json& /*action*/) {
  return std::nullopt;
}

std::optional<GameReply> Game::update_settings(const nlohmann::ordered_json& /*settings*/) {
  return std::nullopt;
}

std::optional<OlympicsResult> Game::get_olympics_result() const { return std::nullopt; }

}  // namespace lancade
