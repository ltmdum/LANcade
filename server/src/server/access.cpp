#include "server/access.hpp"

#include <optional>
#include <string>
#include <string_view>

#include "http/request.hpp"
#include "http/response.hpp"
#include "http/uri.hpp"
#include "server/context.hpp"
#include "server/log.hpp"
#include "shared/utils/access-key.hpp"
#include "shared/utils/json-object.hpp"

namespace lancade {
namespace {

/**
 * @brief The access key a request carries: the `key` query value, else the body's `key`.
 * @param request The request.
 * @return The key, or nullopt when it carries none as text.
 */
std::optional<std::string> request_key(const http::Request& request) {
  if (auto key = request.query("key")) {
    return key;
  }
  const auto* key = json_field(request.body(), "key");
  if (key == nullptr || !key->is_string()) {
    return std::nullopt;
  }
  return key->get<std::string>();
}

}  // namespace

std::optional<AccessLevel> classify_request(const ServerContext& ctx,
                                            const http::Request& request) {
  return classify_access_key(request_key(request), ctx.game_master_role().key(), ctx.player_key());
}

std::string request_page(const http::Request& request) {
  return request.query("page").value_or("");
}

std::optional<http::Response> is_rate_limited(ServerContext& ctx, const http::Request& request) {
  const auto remaining = ctx.auth_rate_limiter().blocked_for(request.client_ip());
  if (remaining.count() == 0) {
    return std::nullopt;
  }
  return http::Response::error(429, "too_many_attempts")
      .header("Retry-After", std::to_string(remaining.count()));
}

void record_auth_failure(ServerContext& ctx, const http::Request& request) {
  if (ctx.auth_rate_limiter().record_failure(request.client_ip())) {
    ctx.log()(LogLevel::warn,
              "Rate limit: " + request.client_ip() + " blocked for 60s after 10 failed attempts");
  }
}

std::string player_url_after_handover(const ServerContext& ctx) {
  return "/p/" + ctx.player_key() + "?newGameMaster=" +
         http::encode_component(ctx.game_master_role().last_handover().value_or(""));
}

std::optional<http::Response> reject_if_handed_over(const ServerContext& ctx,
                                                    const http::Request& request) {
  const auto key = request_key(request);
  if (!key || !ctx.game_master_role().is_retired(*key)) {
    return std::nullopt;
  }
  return http::Response::json(410, json_object({{"error", "game_master_handed_over"},
                                                {"playerUrl", player_url_after_handover(ctx)}}));
}

std::optional<http::Response> reject_if_game_master_connected(const ServerContext& ctx,
                                                              const http::Request& request,
                                                              std::string_view message) {
  if (classify_request(ctx, request) != AccessLevel::game_master ||
      ctx.game_master_role().can_connect(request_page(request))) {
    return std::nullopt;
  }
  return http::Response::json(
      409, json_object({{"error", "game_master_already_connected"}, {"message", message}}));
}

std::optional<http::Response> reject_if_unauthorized(ServerContext& ctx,
                                                     const http::Request& request,
                                                     AccessLevel required) {
  if (auto refused = is_rate_limited(ctx, request)) {
    return refused;
  }
  if (auto refused = reject_if_handed_over(ctx, request)) {
    return refused;
  }
  const auto level = classify_request(ctx, request);
  if (!level || (required == AccessLevel::game_master && level != AccessLevel::game_master)) {
    record_auth_failure(ctx, request);
    return http::Response::error(401, "unauthorized");
  }
  return std::nullopt;
}

}  // namespace lancade
