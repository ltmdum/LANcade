#include "server/event-stream.hpp"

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
#include "server/access.hpp"
#include "server/context.hpp"
#include "server/public-state.hpp"
#include "shared/utils/access-key.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {
namespace {

/// How often the sweep runs.
constexpr std::chrono::seconds kSweepInterval{1};

/**
 * @brief Forgets an event stream that has ended.
 * @param ctx The server's context.
 * @param client The stream.
 */
void remove_event_stream(ServerContext& ctx, std::list<EventStreamClient>::iterator client) {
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
  const auto added = streams.insert(streams.end(), std::move(client));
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
  const std::string page = request_page(request);
  const std::string& ip = request.client_ip();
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
}

Timer start_sweep(ServerContext& ctx) {
  return ctx.clock().set_interval(
      [&ctx] {
        const bool presence_changed = track_presence(ctx);
        const std::string takeover =
            nlohmann::ordered_json(ctx.game_master_role().state(game_needs_game_master(ctx)))
                .dump();
        if (presence_changed || takeover != ctx.last_takeover()) {
          broadcast_state(ctx);
        }
      },
      kSweepInterval);
}

void register_event_stream_route(http::Router& router, ServerContext& ctx) {
  router.get("/api/events",
             [&ctx](const http::Request& request) { return open_event_stream(ctx, request); });
}

}  // namespace lancade
