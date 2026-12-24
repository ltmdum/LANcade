#include "server/event-stream.hpp"

#include <algorithm>
#include <chrono>
#include <list>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <utility>

#include "http/event-stream.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "plugins/empty-session-reset.hpp"
#include "plugins/waiting-players.hpp"
#include "server/access.hpp"
#include "server/context.hpp"
#include "server/public-state.hpp"
#include "shared/utils/access-key.hpp"
#include "shared/utils/clock.hpp"
#include "shared/utils/connection-tracker.hpp"
#include "shared/utils/json-object.hpp"

namespace lancade {
namespace {

/// How often the sweep runs.
constexpr std::chrono::seconds kSweepInterval{1};

/**
 * @brief The event stream holding the Game Master's live connection.
 * @param ctx The server's context.
 * @return It, or the list's end when none is open.
 */
std::list<EventStreamClient>::iterator game_master_stream(ServerContext& ctx) {
  return std::ranges::find_if(ctx.event_streams(), [](const EventStreamClient& client) {
    return client.game_master_page.has_value();
  });
}

/**
 * @brief Frees the Game Master's slot from a stream that holds it, which then only waits to be
 * forgotten.
 * @param ctx The server's context.
 * @param client The stream.
 */
void release_game_master_stream(ServerContext& ctx, EventStreamClient& client) {
  if (client.game_master_page) {
    ctx.game_master_role().disconnect(*client.game_master_page);
    client.game_master_page.reset();
  }
}

/**
 * @brief Forgets an event stream that has ended.
 * @param ctx The server's context.
 * @param client The stream.
 */
void remove_event_stream(ServerContext& ctx, std::list<EventStreamClient>::iterator client) {
  ctx.event_stream_tracker().remove(client->ip);
  release_game_master_stream(ctx, *client);
  ctx.event_streams().erase(client);
}

/**
 * @brief Starts an event stream: the state now and after every change, until the page leaves.
 * @param ctx The server's context.
 * @param client The stream's device and page.
 * @return The stream's response.
 */
http::Response stream_state(ServerContext& ctx, EventStreamClient client) {
  auto& streams = ctx.event_streams();
  if (client.game_master_page) {
    // The Game Master's own page reconnecting, or another once the Game Master went quiet: drop
    // the stale connection.
    if (const auto stale = game_master_stream(ctx); stale != streams.end()) {
      stale->stream.close();
      release_game_master_stream(ctx, *stale);
    }
    ctx.game_master_role().connect(*client.game_master_page);
  }
  const auto added = streams.insert(streams.end(), std::move(client));
  ctx.event_stream_tracker().add(added->ip);
  added->stream.on_close([&ctx, added] { remove_event_stream(ctx, added); });
  added->stream.send("state", build_public_state(ctx).dump());
  return http::Response::event_stream(added->stream);
}

/**
 * @brief Checks a request for an event stream, and opens it if it may have one.
 * @param ctx The server's context.
 * @param request The request.
 * @return The stream, or the refusal.
 */
http::Response open_event_stream(ServerContext& ctx, const http::Request& request) {
  if (auto refused = is_rate_limited(ctx, request)) {
    return *refused;
  }
  if (auto refused = reject_if_handed_over(ctx, request)) {
    return *refused;
  }
  const auto level = classify_request(ctx, request);
  if (!level) {
    record_auth_failure(ctx, request);
    return http::Response::text(401, "Unauthorized");
  }
  if (auto refused = reject_if_game_master_connected(
          ctx, request,
          "Only one Game Master can connect at a time. The current Game Master must disconnect "
          "first.")) {
    return *refused;
  }
  const std::string page = request_page(request);
  const std::string& ip = request.client_ip();
  if (const auto refused = ctx.event_stream_tracker().can_connect(ip)) {
    return http::Response::json(*refused == ConnectionRefusal::server_busy ? 503 : 429,
                                {{"error", *refused}});
  }
  return stream_state(
      ctx,
      {.stream = {},
       .ip = ip,
       .game_master_page = level == AccessLevel::game_master ? std::optional(page) : std::nullopt});
}

}  // namespace

void broadcast_state(ServerContext& ctx) {
  ctx.medal_recorder().record(ctx.game());
  track_presence(ctx);
  const nlohmann::ordered_json state = build_public_state(ctx);
  ctx.last_takeover() = state.at("takeover").dump();
  const std::string payload = state.dump();
  for (const EventStreamClient& client : ctx.event_streams()) {
    client.stream.send("state", payload);
  }
  // Admitted only once the change being broadcast is over, never in the middle of a game's own.
  ctx.clock().defer([&ctx] { ctx.waiting_players().admit(ctx.game()); });
}

Timer start_sweep(ServerContext& ctx) {
  return ctx.clock().set_interval(
      [&ctx] {
        if (EmptySessionReset* reset = ctx.empty_session_reset()) {
          reset->tick();
        }
        const bool presence_changed = track_presence(ctx);
        const bool handed_over = ctx.game_master_role().tick();
        const std::string takeover =
            nlohmann::ordered_json(ctx.game_master_role().state(game_needs_game_master(ctx)))
                .dump();
        if (presence_changed || handed_over || takeover != ctx.last_takeover()) {
          broadcast_state(ctx);
        }
      },
      kSweepInterval);
}

void register_event_stream_route(http::Router& router, ServerContext& ctx) {
  router.get("/api/events",
             [&ctx](const http::Request& request) { return open_event_stream(ctx, request); });
}

void end_game_master_connection(ServerContext& ctx) {
  const auto client = game_master_stream(ctx);
  if (client == ctx.event_streams().end()) {
    return;
  }
  client->stream.send("handover",
                      json_object({{"playerUrl", player_url_after_handover(ctx)}}).dump());
  client->stream.close();
  release_game_master_stream(ctx, *client);
}

}  // namespace lancade
