// A server's routes without a listener, for testing them through HTTP.
#pragma once

#include <nlohmann/json.hpp>
#include <string>

#include "http/router.hpp"
#include "server/context.hpp"
#include "server/settings.hpp"
#include "shared/utils/clock.hpp"
#include "test-host/virtual-clock.hpp"

namespace lancade::testing {

/// A reply's status, and its body as JSON (null when it isn't JSON).
struct JsonReply {
  int status = 0;
  nlohmann::ordered_json body;
};

/// A server's context, API routes and sweep on the virtual clock from kClockStart, answering
/// requests through a fake connection rather than a listener. After each request it runs the
/// follow-up work the request deferred, as the server's event loop would.
class FakeServer {
 public:
  /**
   * @brief A fresh session.
   * @param settings Its settings; keys are 8 characters long unless they say otherwise.
   */
  explicit FakeServer(ServerSettings settings = {});

  /**
   * @brief Sends `GET`.
   * @param path The path and query.
   * @return The reply.
   */
  JsonReply get(const std::string& path);

  /**
   * @brief Sends `GET` for a reply that may not end, such as an event stream.
   * @param path The path and query.
   * @return What the server wrote before it waited.
   */
  std::string open(const std::string& path);

  /**
   * @brief Sends `POST` with a JSON body.
   * @param path The path and query.
   * @param body The body.
   * @return The reply.
   */
  JsonReply post(const std::string& path, const nlohmann::ordered_json& body);

  /**
   * @brief Acts as Game Master: `POST /api/game-master/<action>` with the Game Master key.
   * @param action The route's last part.
   * @param body The rest of the body.
   * @return The reply.
   */
  JsonReply game_master(const std::string& action,
                        nlohmann::ordered_json body = nlohmann::ordered_json::object());

  /**
   * @brief Joins a player with the player key.
   * @param name Their name.
   * @return Their ID.
   */
  std::string join(const std::string& name);

  /**
   * @brief The server's state, as the player key reads it.
   * @return It.
   */
  nlohmann::ordered_json state();

  /**
   * @brief The clock, to move it.
   * @return It.
   */
  VirtualClock& clock();

  /**
   * @brief The server's context.
   * @return It.
   */
  ServerContext& context();

  /**
   * @brief The server's routes, for a test that holds its own connections.
   * @return Them.
   */
  [[nodiscard]] const http::Router& router() const;

 private:
  /// Runs the follow-up work deferred so far, without moving the clock.
  void run_follow_up_work();

  VirtualClock clock_{kClockStart};
  ServerContext context_;
  http::Router router_;
  Timer sweep_;
};

}  // namespace lancade::testing
