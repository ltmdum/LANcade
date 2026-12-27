// The C++ copies of shared/src/api.ts that games answer with: a game's replies, and how the
// routes send them. A game's own extra fields (such as Last Word Standing's `matchId`) are optional
// members, added by the port of the game that sends them.
#pragma once

#include <cstdint>
#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "http/response.hpp"
#include "shared/types.hpp"

namespace lancade {

/// `GameReply` (`OkResponse | Refusal`): done, or refused, saying why. `GameReply{}` is done;
/// `GameReply{.ok = false, .reason = "not_voting"}` refuses.
struct GameReply {
  bool ok = true;
  /// Why it was refused, such as `not_voting`; set only when `ok` is false.
  std::optional<std::string> reason = std::nullopt;
};

/// `WordAccepted['role']`: an Undercover game's role for a player.
enum class UndercoverRole : std::uint8_t { undercover, civilian };

/// `WordReply` (`WordAccepted | WordRefusal`): a game's answer to a word or command word.
struct WordReply {
  bool ok = true;
  /// Why the word was refused; set only when `ok` is false.
  std::optional<std::string> reason = std::nullopt;
  /// Undercover Agent and Double Bluff, on `REVEAL`: the player's role.
  std::optional<UndercoverRole> role = std::nullopt;
  /// 5 Letter Word: how the guess scored.
  std::optional<GuessResult> result = std::nullopt;
  /// Whether to send `accepted: true`, which the route adds to every word it accepts.
  bool accepted = false;
  /// `duplicate`: who already has the word.
  std::optional<std::string> blocked_by_name = std::nullopt;
  /// `already_used_by_self` and `used_in_previous_game`: the word, lower case.
  std::optional<std::string> blocked_word = std::nullopt;
  /// Multicat's `already_used_by_self`: the category the word was used for.
  std::optional<std::string> blocked_category = std::nullopt;
};

/// `CategoryChosen | Refusal`: the category chosen or added, or why not.
struct CategoryReply {
  bool ok = true;
  /// Why not; set only when `ok` is false.
  std::optional<std::string> reason = std::nullopt;
  /// The category; set only when `ok` is true.
  std::optional<std::string> category = std::nullopt;
};

/// `CategoriesChosen | Refusal`: the categories chosen, or why not.
struct CategoriesReply {
  bool ok = true;
  /// Why not; set only when `ok` is false.
  std::optional<std::string> reason = std::nullopt;
  /// The categories; set only when `ok` is true.
  std::optional<std::vector<std::string>> categories = std::nullopt;
};

/**
 * @brief A refusal: any of the replies above, not done, saying why.
 * @param reason Why, such as `not_voting`.
 * @return It.
 */
template <typename Reply = GameReply>
[[nodiscard]] Reply refused(std::string reason) {
  Reply reply;
  reply.ok = false;
  reply.reason = std::move(reason);
  return reply;
}

/**
 * @brief Writes a reply as JSON.
 * @param json Where.
 * @param reply The reply.
 */
void to_json(nlohmann::ordered_json& json, const GameReply& reply);

/// @copydoc to_json(nlohmann::ordered_json&, const GameReply&)
void to_json(nlohmann::ordered_json& json, const WordReply& reply);

/// @copydoc to_json(nlohmann::ordered_json&, const GameReply&)
void to_json(nlohmann::ordered_json& json, const CategoryReply& reply);

/// @copydoc to_json(nlohmann::ordered_json&, const GameReply&)
void to_json(nlohmann::ordered_json& json, const CategoriesReply& reply);

/**
 * @brief A game's reply as the routes send it: 200, or 400 when it refuses.
 * @param reply The reply, any of the above.
 * @return The response.
 */
template <typename Reply>
[[nodiscard]] http::Response reply_of(const Reply& reply) {
  return http::Response::json(reply.ok ? 200 : 400, reply);
}

}  // namespace lancade
