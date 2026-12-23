#include "test-host/clock-route.hpp"

#include <chrono>
#include <cmath>
#include <cstdint>
#include <memory>
#include <nlohmann/json.hpp>
#include <optional>
#include <utility>

#include "create-server.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "test-host/virtual-clock.hpp"

namespace lancade {
namespace {

/// The largest whole number JavaScript holds exactly, as `Number.MAX_SAFE_INTEGER`.
constexpr std::int64_t kMaxSafeInteger = (std::int64_t{1} << 53) - 1;

/**
 * @brief Reads `advanceMs` as Node's route does: a number that `Number.isSafeInteger` accepts,
 * from zero up.
 * @param body The request's body.
 * @return How far to move, or nullopt when it isn't such a number.
 */
std::optional<std::chrono::milliseconds> advance_of(const nlohmann::ordered_json& body) {
  const auto found = body.is_object() ? body.find("advanceMs") : body.end();
  if (found == body.end() || !found->is_number()) {
    return std::nullopt;
  }
  // JSON's 2e3 is a whole number too.
  const auto value = found->get<double>();
  if (value != std::trunc(value) || value < 0 || value > static_cast<double>(kMaxSafeInteger)) {
    return std::nullopt;
  }
  return std::chrono::milliseconds(static_cast<std::int64_t>(value));
}

}  // namespace

ExtraRoute clock_route(std::shared_ptr<VirtualClock> clock) {
  return {http::Method::post, "/__test/clock",
          [clock = std::move(clock)](const http::Request& request) {
            const auto advance = advance_of(request.body());
            if (!advance) {
              return http::Response::json(400, {{"error", "invalid_request"}});
            }
            clock->advance(*advance);
            return http::Response::json(200, {{"now", clock->now()}});
          }};
}

}  // namespace lancade
