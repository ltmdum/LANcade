// The pre-round 3-2-1-GO countdown's timings.
#pragma once

#include <chrono>

namespace lancade {

/// How long the pre-round 3-2-1-GO countdown's digits take. A game opts in by setting its
/// definition's `start_countdown` to this.
inline constexpr std::chrono::milliseconds kStartCountdown{3000};

/// The extra wait after the countdown's digits before the round clock starts, so the GO flash
/// and the overlay's fade have fully played.
inline constexpr std::chrono::milliseconds kStartCountdownTail{1000};

}  // namespace lancade
