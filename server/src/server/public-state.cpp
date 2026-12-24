#include "server/public-state.hpp"

#include <cstddef>
#include <nlohmann/json.hpp>
#include <string>
#include <vector>

#include "plugins/types.hpp"
#include "server/context.hpp"
#include "shared/types.hpp"
#include "shared/utils/json-object.hpp"

namespace lancade {
namespace {

/**
 * @brief Everyone in the session.
 * @param ctx The server's context.
 * @return The players' IDs, in the order they joined.
 */
std::vector<std::string> session_player_ids(ServerContext& ctx) {
  return ctx.player_store().get_player_ids();
}

}  // namespace

nlohmann::ordered_json build_public_state(ServerContext& ctx) {
  const Game& game = ctx.game();
  const std::string& id = ctx.current_game().selected_id;
  const GameDefinition* current = ctx.registry().get_game(id);
  const ServerSettings& settings = ctx.settings();
  nlohmann::ordered_json state = game.get_state();
  state.update(json_object({
      {"game", GameInfo{.id = id, .name = current != nullptr ? current->name : "Unknown"}},
      {"games", ctx.registry().list_enabled_games()},
      {"olympics", ctx.session().medal_tally},
      {"pendingStart", nullable(ctx.current_game().pending_start)},
      {"lifecycleStage", game.get_lifecycle_stage()},
      // Nobody waits for a round to end to join until LANcade#72.
      {"waitingPlayers", std::vector<PlayerInfo>{}},
      {"inactivePlayerIds", ctx.presence().inactive()},
      {"offlinePlayerIds", ctx.presence().offline()},
      {"ejection", nullable(ctx.waiting_players().ejection(game))},
      {"minPlayers", current != nullptr ? current->min_players : std::size_t{1}},
      {"takeover", ctx.game_master_role().state(game_needs_game_master(ctx))},
      // No Game Master page says who they play as until LANcade#71.
      {"gameMasterId", nullptr},
      {"sessionId", ctx.session_id()},
      {"playerColours", ctx.player_colours().update(session_player_ids(ctx))},
      {"joinPath", "/p/" + ctx.player_key()},
      {"firstPlayerGameMaster", settings.first_player_game_master},
      {"offlineHost", settings.offline_host},
  }));
  return state;
}

bool game_needs_game_master(ServerContext& ctx) {
  return ctx.game().get_lifecycle_stage() != LifecycleStage::playing ||
         !ctx.presence().inactive().empty();
}

bool track_presence(ServerContext& ctx) {
  return ctx.presence().track(ctx.game(), session_player_ids(ctx));
}

}  // namespace lancade
