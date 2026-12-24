#include "server/current-game.hpp"

#include <string_view>

#include "plugins/types.hpp"
#include "server/context.hpp"
#include "server/event-stream.hpp"
#include "server/log.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {

void cancel_pending_start(ServerContext& ctx) {
  CurrentGame& current = ctx.current_game();
  current.pending_start_timer = Timer();
  current.pending_start.reset();
}

bool ensure_game(ServerContext& ctx, std::string_view game_id) {
  const GameDefinition* definition = ctx.registry().get_game(game_id);
  if (definition == nullptr) {
    return false;
  }
  CurrentGame& current = ctx.current_game();
  // The game being replaced goes first, cancelling its timers.
  current.instance.reset();
  current.selected_id = definition->id;
  current.instance = definition->create(ctx.game_context([&ctx] { broadcast_state(ctx); }));
  return true;
}

void reset_to_default_game(ServerContext& ctx) {
  cancel_pending_start(ctx);
  ensure_game(ctx, ctx.registry().get_default_game_id());
  ctx.renew_session_id();
  ctx.log()(LogLevel::info, "Nobody was connected, so the session was reset.");
}

}  // namespace lancade
