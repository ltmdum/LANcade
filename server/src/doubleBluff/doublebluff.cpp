#include "doubleBluff/doublebluff.hpp"

#include <algorithm>
#include <bit>
#include <cstddef>
#include <cstdint>
#include <iterator>
#include <nlohmann/json.hpp>
#include <optional>
#include <set>
#include <string>
#include <utility>
#include <vector>

#include "plugins/types.hpp"
#include "shared/api.hpp"
#include "shared/utils/contains.hpp"
#include "shared/utils/json-object.hpp"
#include "shared/utils/normalize-word.hpp"
#include "shared/utils/random.hpp"
#include "undercovershared/match.hpp"
#include "undercovershared/undercover-engine.hpp"

namespace lancade {
namespace {

/// A civilian, whose clue shown for the vote may be their other one.
struct Civilian {
  /// Their place among the participants.
  std::size_t index = 0;
  /// The clue not picked at random.
  std::string other;
};

/**
 * @brief How many clues shown repeat a word shown already, in any case.
 * @param shown Each player's clue shown.
 * @return The repeats beyond each word's first.
 */
std::size_t count_duplicate_words(const std::vector<std::string>& shown) {
  std::set<std::string> seen;
  std::size_t duplicates = 0;
  for (const std::string& word : shown) {
    if (!seen.insert(normalize_word(word)).second) {
      duplicates += 1;
    }
  }
  return duplicates;
}

/// How many bits JavaScript's shifts take: a shift by n shifts by n modulo 32.
constexpr std::size_t kJsShiftBits = 32;

/**
 * @brief The clues shown once some civilians show their other clue.
 * @param shown Each player's clue picked at random.
 * @param civilians The civilians.
 * @param mask Which civilians show their other clue, a bit each, in their order. As Node's
 * `mask >> i` reads it, civilian i is bit i modulo 32, so from 33 civilians a bit flips every
 * 32nd civilian.
 * @return The clues shown.
 */
std::vector<std::string> flip(std::vector<std::string> shown,
                              const std::vector<Civilian>& civilians, std::uint32_t mask) {
  for (std::size_t i = 0; i < civilians.size(); ++i) {
    if (((mask >> (i % kJsShiftBits)) & 1U) == 1U) {
      shown.at(civilians[i].index) = civilians[i].other;
    }
  }
  return shown;
}

/**
 * @brief How many masks Node tries for some civilians: JavaScript's `1 << n`, which shifts by n
 * modulo 32, and is negative, so none, when that is 31.
 * @param civilians How many civilians there are.
 * @return The masks' count.
 */
std::uint32_t mask_count(std::size_t civilians) {
  const std::size_t shift = civilians % kJsShiftBits;
  return shift == kJsShiftBits - 1 ? 0 : std::uint32_t{1} << shift;
}

/**
 * @brief The clues to show, as few words twice as can be. The picks are kept when they show no
 * word twice; else each set of civilians showing their other clue is tried, fewest first, then by
 * their mask's value, as Node sorts its masks, and the first set repeating the fewest words wins.
 * As in Node, the time doubles with each civilian when repeats can't all be avoided, and its
 * 32-bit masks wrap from 31 civilians: only the sets of the first n modulo 32 are tried, and none
 * when that is 31.
 * @param picked Each player's clue picked at random.
 * @param civilians The civilians.
 * @return The clues shown.
 */
std::vector<std::string> fewest_duplicates(const std::vector<std::string>& picked,
                                           const std::vector<Civilian>& civilians) {
  std::vector<std::string> best = picked;
  std::size_t best_score = count_duplicate_words(picked);
  const std::uint32_t masks = mask_count(civilians.size());
  for (std::size_t flips = 1; flips <= civilians.size() && best_score > 0; ++flips) {
    for (std::uint32_t mask = 1; mask < masks && best_score > 0; ++mask) {
      if (static_cast<std::size_t>(std::popcount(mask)) != flips) {
        continue;
      }
      std::vector<std::string> candidate = flip(picked, civilians, mask);
      const std::size_t score = count_duplicate_words(candidate);
      if (score < best_score) {
        best_score = score;
        best = std::move(candidate);
      }
    }
  }
  return best;
}

}  // namespace

void to_json(nlohmann::ordered_json& json, const DoubleBluffSubmission& submission) {
  json = json_object({{"playerId", submission.player_id},
                      {"playerName", submission.player_name},
                      {"clues", submission.clues},
                      {"displayedClue", nullable(submission.displayed_clue)}});
}

void to_json(nlohmann::ordered_json& json, const DoubleBluffClues& clues) {
  json = json_object({{"firstClues", clues.first_clues},
                      {"submissions", clues.submissions},
                      {"submittedPlayerIds", clues.submitted_player_ids}});
}

DoubleBluffGame::DoubleBluffGame(GameContext context)
    : UndercoverEngine(std::move(context), "doublebluff:used-words") {}

void DoubleBluffGame::begin_clues() {
  clue_phase_ = 1;
  submitted_player_ids_.clear();
}

WordReply DoubleBluffGame::submit_clue(const std::string& player_id, const std::string& word) {
  if (!contains(match().participants, player_id)) {
    return {.ok = false, .reason = "not_participant"};
  }
  if (contains(submitted_player_ids_, player_id)) {
    return {.ok = false, .reason = "already_submitted"};
  }
  return clue_phase_ == 1 ? submit_first_clue(player_id, word)
                          : submit_second_clue(player_id, word);
}

WordReply DoubleBluffGame::submit_first_clue(const std::string& player_id,
                                             const std::string& word) {
  if (is_secret_word(word)) {
    finish_on_secret_word(player_id);
    return {};
  }
  first_submissions_[player_id] = word;
  submitted_player_ids_.push_back(player_id);
  const UndercoverMatch& round = match();
  if (submitted_player_ids_.size() < round.participants.size()) {
    context().on_state_change();
    return {};
  }
  clue_phase_ = 2;
  submitted_player_ids_.clear();
  std::vector<std::string> civilian_clues;
  for (const std::string& id : round.participants) {
    if (id != round.undercover_player_id) {
      civilian_clues.push_back(first_submissions_.at(id));
    }
  }
  shuffle(civilian_clues, context().random());
  first_clues_ = std::move(civilian_clues);
  context().on_state_change();
  return {};
}

WordReply DoubleBluffGame::submit_second_clue(const std::string& player_id,
                                              const std::string& word) {
  const bool secret = is_secret_word(word);
  if (!secret && repeats_first_clue(player_id, normalize_word(word))) {
    return {.ok = false, .reason = "duplicate_first_clue"};
  }
  second_submissions_[player_id] = word;
  submitted_player_ids_.push_back(player_id);
  if (secret) {
    finish_on_secret_word(player_id);
    return {};
  }
  if (second_submissions_.size() < match().participants.size()) {
    context().on_state_change();
    return {};
  }
  build_displayed_clues();
  clue_phase_ = 0;
  first_clues_.clear();
  move_to_voting();
  return {};
}

bool DoubleBluffGame::repeats_first_clue(const std::string& player_id,
                                         const std::string& word) const {
  // Every participant gives a first clue before the second wave.
  if (normalize_word(first_submissions_.at(player_id)) == word) {
    return true;
  }
  return player_id == match().undercover_player_id &&
         std::ranges::any_of(first_clues_, [&word](const std::string& clue) {
           return normalize_word(clue) == word;
         });
}

void DoubleBluffGame::build_displayed_clues() {
  const UndercoverMatch& round = match();
  std::vector<std::string> picked;
  std::vector<Civilian> civilians;
  for (const std::string& id : round.participants) {
    if (id == round.undercover_player_id) {
      picked.push_back(second_submissions_.at(id));
      continue;
    }
    const std::vector<std::string> pair{first_submissions_.at(id), second_submissions_.at(id)};
    const std::string& pick = pick_random(pair, context().random());
    // A second clue never repeats the first, so the two differ.
    civilians.push_back({.index = picked.size(), .other = pick == pair[0] ? pair[1] : pair[0]});
    picked.push_back(pick);
  }
  const std::vector<std::string> shown = fewest_duplicates(picked, civilians);
  for (std::size_t i = 0; i < shown.size(); ++i) {
    displayed_clues_[round.participants[i]] = shown[i];
  }
}

std::vector<std::string> DoubleBluffGame::waiting_on_clues() const {
  std::vector<std::string> waiting;
  std::ranges::copy_if(
      match().participants, std::back_inserter(waiting),
      [this](const std::string& id) { return !contains(submitted_player_ids_, id); });
  return waiting;
}

void DoubleBluffGame::clear_clues() {
  clue_phase_ = 0;
  first_submissions_.clear();
  second_submissions_.clear();
  displayed_clues_.clear();
  first_clues_.clear();
  submitted_player_ids_.clear();
}

bool DoubleBluffGame::should_expose_all_clues() const {
  const UndercoverPhase state = match().state;
  // A round ends with a reason, idle or finished, until the next starts.
  return state == UndercoverPhase::voting || state == UndercoverPhase::guessing ||
         match().finish_reason.has_value();
}

std::vector<DoubleBluffSubmission> DoubleBluffGame::public_submissions() const {
  const UndercoverMatch& round = match();
  const bool include_all = should_expose_all_clues();
  std::vector<DoubleBluffSubmission> submissions;
  for (const std::string& id : round.participants) {
    // A player gives a second clue only after their first.
    const auto first = first_submissions_.find(id);
    if (first == first_submissions_.end()) {
      continue;
    }
    const auto second = second_submissions_.find(id);
    const auto displayed = displayed_clues_.find(id);
    DoubleBluffSubmission submission{
        .player_id = id,
        .player_name = context().player_store().get_player_name(id),
        .clues = {},
        .displayed_clue = displayed == displayed_clues_.end()
                              ? std::nullopt
                              : std::optional<std::string>(displayed->second)};
    // Before the vote, no clue is shown yet; from it, both are, the agent's second only.
    if (include_all && id != round.undercover_player_id) {
      submission.clues.push_back(first->second);
    }
    if (include_all && second != second_submissions_.end()) {
      submission.clues.push_back(second->second);
    }
    submissions.push_back(std::move(submission));
  }
  return submissions;
}

void DoubleBluffGame::show_clues(UndercoverMatchState& shown) const {
  const bool submitting = match().state == UndercoverPhase::submitting;
  shown.clue_phase = submitting ? clue_phase_ : 0;
  // The civilians' first clues are gathered as the second wave starts, and shown only in it.
  shown.clues = DoubleBluffClues{
      .first_clues = submitting ? first_clues_ : std::vector<std::string>{},
      .submissions = public_submissions(),
      .submitted_player_ids = submitted_player_ids_,
  };
}

}  // namespace lancade
