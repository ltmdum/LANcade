// Who holds the Game Master role.
#pragma once

#include <chrono>
#include <cstdint>
#include <functional>
#include <optional>
#include <set>
#include <string>
#include <string_view>

#include "shared/types.hpp"
#include "shared/utils/clock.hpp"

namespace lancade {

/// How long the Game Master must have been away before players may ask to take over.
inline constexpr std::chrono::milliseconds kTakeoverAfter{20'000};

/// The outcome of asking to take over: a claim token, or why not.
struct TakeoverRequestOutcome {
  bool ok = true;
  /// The one-time token to claim the Game Master key with once granted; set when `ok`.
  std::string token;
  /// `game_master_online` or `already_requested`; set when not `ok`.
  std::string error;
};

/// Who holds the Game Master role, and how a player takes it over when the Game Master may be
/// offline. Players may ask once the Game Master has been away for kTakeoverAfter; the first to
/// ask is put to the Game Master, and becomes Game Master if the Game Master accepts or doesn't
/// answer within kAnswerWithin. The Game Master key then changes, so the old Game Master link
/// stops working and nobody can push the new Game Master out.
class GameMasterRole {
 public:
  /**
   * @brief The role for a fresh session.
   * @param clock Where the role reads the time. It must outlive the role.
   * @param new_key Makes a new Game Master key.
   * @param first_player_game_master Whether the first player to ask becomes Game Master before
   * any Game Master connects (`FIRST_PLAYER_GAME_MASTER`).
   * @param on_handover Called after each handover.
   */
  GameMasterRole(const Clock& clock, std::function<std::string()> new_key,
                 bool first_player_game_master, std::function<void()> on_handover);

  /**
   * @brief The current Game Master key.
   * @return It.
   */
  [[nodiscard]] const std::string& key() const;

  /**
   * @brief Whether a key was the Game Master key before a take-over or a reset.
   * @param key The key.
   * @return True for a retired Game Master key.
   */
  [[nodiscard]] bool is_retired(std::string_view key) const;

  /**
   * @brief Records a heartbeat from a Game Master page.
   * @param page_id The page's id, which it chose when it loaded.
   * @param player_id The player the Game Master plays as, or nullopt while they only watch.
   * @return True if that changed which player is the Game Master.
   */
  bool heartbeat(const std::string& page_id, const std::optional<std::string>& player_id);

  /**
   * @brief Which player is the Game Master, as their page last said.
   * @return Their ID, or nullopt while they only watch or before their page says.
   */
  [[nodiscard]] const std::optional<std::string>& player_id() const;

  /**
   * @brief Whether a Game Master page may open the Game Master's live connection. There is only
   * ever one: the same page may always replace its own (stale) connection, but another page
   * only once the holder has been silent for kOfflineAfter, so nobody can push out a Game
   * Master who is still there.
   * @param page_id The page's id.
   * @return True if it may connect.
   */
  [[nodiscard]] bool can_connect(std::string_view page_id) const;

  /**
   * @brief Records that a Game Master page now holds the Game Master's live connection.
   * @param page_id The page's id.
   */
  void connect(const std::string& page_id);

  /**
   * @brief Records that a Game Master page's live connection has closed.
   * @param page_id The page's id.
   */
  void disconnect(std::string_view page_id);

  /**
   * @brief Asks to take over as Game Master. With nobody to ask (first-player Game Master on
   * and no Game Master yet), the role is granted straight away.
   * @param player The current player asking.
   * @return A one-time token to claim the Game Master key with once granted, or why not.
   */
  TakeoverRequestOutcome request(const PlayerInfo& player);

  /**
   * @brief The Game Master's answer to the waiting request.
   * @param accept Whether the Game Master agrees to hand over.
   * @return False if nobody has asked.
   */
  bool answer(bool accept);

  /**
   * @brief Grants a request the Game Master hasn't answered in time. Call about once a second.
   * @return True if the role was just handed over.
   */
  bool tick();

  /**
   * @brief Swaps a granted request's token for the new Game Master key. Works once.
   * @param token The token the request returned.
   * @return The new Game Master key, or nullopt.
   */
  std::optional<std::string> claim(std::string_view token);

  /**
   * @brief The take-over state everyone sees.
   * @param game_needs_game_master Whether the game is at a point only the Game Master can move
   * on from.
   * @return It.
   */
  [[nodiscard]] GameMasterTakeoverState state(bool game_needs_game_master) const;

  /**
   * @brief Who took over most recently.
   * @return Their name, or nullopt if nobody has.
   */
  [[nodiscard]] const std::optional<std::string>& last_handover() const;

  /// Starts again as if the server had just started: nobody has been Game Master, so the next
  /// player to ask becomes Game Master straight away. The Game Master key changes, and the old
  /// one is retired, so a former Game Master's page carries on as a player.
  void reset();

 private:
  /// The Game Master page holding the live connection, and when it was last heard from.
  struct Holder {
    std::string page_id;
    std::int64_t seen_at = 0;
  };

  /// A request waiting for the Game Master's answer until `ends_at`.
  struct Pending {
    PlayerInfo player;
    std::string token;
    std::int64_t ends_at = 0;
  };

  /// A granted request's token, and the key it claims.
  struct Granted {
    std::string token;
    std::string key;
  };

  /**
   * @brief Whether players may ask to take over, whatever the game is doing.
   * @return True if a request would be accepted.
   */
  [[nodiscard]] bool may_ask() const;

  /**
   * @brief Hands the role to a player: retires the Game Master key and makes a new one that
   * only their token can claim.
   * @param player The player taking over.
   * @param token Their claim token.
   */
  void grant(const PlayerInfo& player, const std::string& token);

  /// Retires the Game Master key and makes a new one.
  void renew_key();

  const Clock* clock_;
  std::function<std::string()> new_key_;
  bool first_player_game_master_;
  std::function<void()> on_handover_;
  std::string key_;
  std::set<std::string, std::less<>> retired_;
  /// When a Game Master page was last heard from; nullopt before any has been.
  std::optional<std::int64_t> last_seen_;
  std::optional<Holder> holder_;
  std::optional<Pending> pending_;
  std::optional<Granted> granted_;
  std::optional<std::string> handover_name_;
  std::optional<std::string> game_master_player_;
};

}  // namespace lancade
