#include "plugins/medal-recorder.hpp"

#include <algorithm>
#include <string>
#include <utility>
#include <vector>

#include "plugins/types.hpp"
#include "shared/olympics.hpp"
#include "shared/stores/player-store.hpp"
#include "shared/stores/session-store.hpp"
#include "shared/types.hpp"

namespace lancade {

MedalTally merge_medal_tallies(const std::vector<MedalTally>& tallies) {
  MedalTally merged;
  for (const MedalTally& tally : tallies) {
    for (const auto& [name, medals] : tally) {
      MedalCounts& sum = merged[name];
      sum.gold += medals.gold;
      sum.silver += medals.silver;
      sum.bronze += medals.bronze;
      sum.total += medals.total;
    }
  }
  return merged;
}

MedalRecorder::MedalRecorder(Session& session) : session_(&session) {}

void MedalRecorder::record(const Game& game) {
  if (game.get_lifecycle_stage() != LifecycleStage::complete) {
    awarded_ = false;
    return;
  }
  if (awarded_) {
    return;
  }
  const auto result = game.get_olympics_result();
  if (!result) {
    return;
  }
  awarded_ = true;
  const MedalTally awarded = award_medals(result->podium, result->player_count);
  session_->medal_tally =
      merge_medal_tallies({session_->medal_tally.value_or(MedalTally{}), awarded});
}

void MedalRecorder::rename(const std::string& from, const std::string& to) {
  auto& tally = session_->medal_tally;
  if (!tally || tally->count(from) == 0) {
    return;
  }
  const MedalTally moved{{to, tally->at(from)}};
  tally->erase(from);
  tally = merge_medal_tallies({*tally, moved});
}

bool MedalRecorder::has_medals(const std::string& name) const {
  const auto& tally = session_->medal_tally;
  return tally && std::ranges::any_of(
                      *tally, [&name](const auto& entry) { return same_name(entry.first, name); });
}

}  // namespace lancade
