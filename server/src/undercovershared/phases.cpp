#include "undercovershared/phases.hpp"

#include <algorithm>
#include <functional>
#include <iterator>
#include <string>
#include <vector>

#include "shared/api.hpp"
#include "shared/utils/contains.hpp"
#include "undercovershared/match.hpp"

namespace lancade {
namespace {

/**
 * @brief The participants not in a list.
 * @param match The match.
 * @param done Those to leave out.
 * @return The others, in the round's order.
 */
std::vector<std::string> participants_except(const UndercoverMatch& match,
                                             const std::vector<std::string>& done) {
  std::vector<std::string> left;
  std::ranges::copy_if(match.participants, std::back_inserter(left),
                       [&done](const std::string& id) { return !contains(done, id); });
  return left;
}

}  // namespace

WordReply handle_reveal_action(UndercoverMatch& match, const std::string& player_id) {
  if (contains(match.revealed_player_ids, player_id)) {
    return {.ok = false, .reason = "already_revealed"};
  }
  match.revealed_player_ids.push_back(player_id);
  return {.role = player_id == match.undercover_player_id ? UndercoverRole::undercover
                                                          : UndercoverRole::civilian};
}

WordReply handle_ready_action(UndercoverMatch& match, const std::string& player_id,
                              const std::function<void()>& on_all_ready) {
  if (!contains(match.revealed_player_ids, player_id)) {
    return {.ok = false, .reason = "must_reveal_first"};
  }
  if (contains(match.ready_player_ids, player_id)) {
    return {.ok = false, .reason = "already_acted"};
  }
  match.ready_player_ids.push_back(player_id);
  if (participants_except(match, match.ready_player_ids).empty()) {
    on_all_ready();
  }
  return {};
}

std::vector<std::string> get_undercover_waiting_on(
    const UndercoverMatch& match,
    const std::function<std::vector<std::string>()>& waiting_on_clues) {
  switch (match.state) {
    case UndercoverPhase::reveal:
      return participants_except(match, match.ready_player_ids);
    case UndercoverPhase::submitting:
      return waiting_on_clues();
    case UndercoverPhase::voting:
      return participants_except(match, voted_player_ids(match));
    case UndercoverPhase::guessing:
      // The agent is chosen as the round starts.
      return {match.undercover_player_id.value_or("")};
    default:
      return {};
  }
}

bool end_round_for_ejection(UndercoverMatch& match) {
  if (match.state == UndercoverPhase::idle || match.state == UndercoverPhase::finished) {
    return false;
  }
  match.state = UndercoverPhase::idle;
  match.finish_reason = std::string(kPlayerEjected);
  return true;
}

}  // namespace lancade
