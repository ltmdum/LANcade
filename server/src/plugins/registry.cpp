#include "plugins/registry.hpp"

#include <algorithm>
#include <iterator>
#include <string>
#include <string_view>
#include <vector>

#include "plugins/types.hpp"
#include "shared/types.hpp"

namespace lancade {

GameRegistry::GameRegistry(const std::vector<GameDefinition>& games) : games_(&games) {}

std::vector<std::string> GameRegistry::set_enabled_games(const std::vector<std::string>& ids) {
  std::vector<std::string> unknown;
  enabled_.clear();
  for (const std::string& id : ids) {
    const auto game = std::ranges::find(*games_, id, &GameDefinition::id);
    if (game == games_->end()) {
      unknown.push_back(id);
    } else if (game->create != nullptr && !is_enabled(id)) {
      enabled_.push_back(&*game);
    }
  }
  return unknown;
}

std::vector<std::string> GameRegistry::get_all_registered_ids() const {
  std::vector<std::string> ids;
  std::ranges::transform(*games_, std::back_inserter(ids), &GameDefinition::id);
  return ids;
}

std::vector<const GameDefinition*> GameRegistry::list_all_games() const {
  std::vector<const GameDefinition*> games;
  for (const GameDefinition& game : *games_) {
    if (game.create != nullptr) {
      games.push_back(&game);
    }
  }
  return games;
}

const GameDefinition* GameRegistry::get_game(std::string_view id) const {
  const auto game = std::ranges::find(enabled_, id, &GameDefinition::id);
  return game == enabled_.end() ? nullptr : *game;
}

const std::vector<const GameDefinition*>& GameRegistry::enabled_games() const { return enabled_; }

std::vector<GameInfo> GameRegistry::list_enabled_games() const {
  std::vector<GameInfo> games;
  std::ranges::transform(enabled_, std::back_inserter(games), [](const GameDefinition* game) {
    return GameInfo{.id = game->id, .name = game->name};
  });
  return games;
}

std::string GameRegistry::get_default_game_id() const {
  return enabled_.empty() ? "" : enabled_.front()->id;
}

bool GameRegistry::is_enabled(std::string_view id) const { return get_game(id) != nullptr; }

}  // namespace lancade
