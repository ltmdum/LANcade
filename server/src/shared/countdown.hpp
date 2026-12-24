// The C++ copy of shared/src/countdown.ts: the pre-round countdown everyone sees.
#pragma once

#include <cstdint>
#include <nlohmann/json.hpp>

namespace lancade {

/// `StartPending`: a round waiting to start after the pre-round 3-2-1-GO countdown. The round
/// clock doesn't start until `starts_at`.
struct StartPending {
  /// When the countdown began, in ms since the Unix epoch.
  std::int64_t started_at = 0;
  /// When the round begins.
  std::int64_t starts_at = 0;
};

/**
 * @brief Writes a pending start as JSON.
 * @param json Where.
 * @param pending The pending start.
 */
void to_json(nlohmann::ordered_json& json, const StartPending& pending);

}  // namespace lancade
