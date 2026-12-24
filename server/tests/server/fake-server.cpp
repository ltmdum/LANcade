#include "server/fake-server.hpp"

#include <chrono>
#include <nlohmann/json.hpp>
#include <string>
#include <string_view>

#include "http/fake-client.hpp"
#include "http/router.hpp"
#include "server/context.hpp"
#include "server/event-stream.hpp"
#include "server/game-master-routes.hpp"
#include "server/session-routes.hpp"
#include "server/settings.hpp"
#include "test-host/virtual-clock.hpp"

namespace lancade::testing {
namespace {

/**
 * @brief Settings with keys 8 characters long unless they say otherwise.
 * @param settings The settings.
 * @return Them.
 */
ServerSettings with_keys(ServerSettings settings) {
  if (settings.key_length == 0) {
    settings.key_length = 8;
  }
  return settings;
}

/**
 * @brief Sends one request on a fresh connection and reads the reply.
 * @param router The routes.
 * @param bytes The request.
 * @return Its status, and its body as JSON or null.
 */
JsonReply send(const http::Router& router, std::string_view bytes) {
  http::testing::FakeClient client(router);
  const auto reply = http::testing::reply(client.send(bytes));
  const bool json = http::testing::header(reply, "Content-Type").starts_with("application/json");
  return {.status = reply.status,
          .body = json ? nlohmann::ordered_json::parse(reply.body) : nlohmann::ordered_json()};
}

}  // namespace

FakeServer::FakeServer(ServerSettings settings)
    : context_(with_keys(std::move(settings)), clock_, [](LogLevel, std::string_view) {}) {
  register_session_routes(router_, context_);
  register_game_master_routes(router_, context_);
  sweep_ = start_sweep(context_);
}

JsonReply FakeServer::get(const std::string& path) {
  const JsonReply reply = send(router_, http::testing::raw_request("GET " + path + " HTTP/1.1"));
  run_follow_up_work();
  return reply;
}

std::string FakeServer::open(const std::string& path) {
  http::testing::FakeClient client(router_);
  std::string written = client.send(http::testing::raw_request("GET " + path + " HTTP/1.1"));
  run_follow_up_work();
  return written;
}

JsonReply FakeServer::post(const std::string& path, const nlohmann::ordered_json& body) {
  const JsonReply reply =
      send(router_, http::testing::raw_request("POST " + path + " HTTP/1.1",
                                               {"Content-Type: application/json"}, body.dump()));
  run_follow_up_work();
  return reply;
}

JsonReply FakeServer::game_master(const std::string& action, nlohmann::ordered_json body) {
  body["key"] = context_.game_master_role().key();
  return post("/api/game-master/" + action, body);
}

std::string FakeServer::join(const std::string& name) {
  return post("/api/players/join", {{"key", context_.player_key()}, {"name", name}})
      .body.at("playerId");
}

nlohmann::ordered_json FakeServer::state() {
  return get("/api/state?key=" + context_.player_key()).body;
}

VirtualClock& FakeServer::clock() { return clock_; }

ServerContext& FakeServer::context() { return context_; }

const http::Router& FakeServer::router() const { return router_; }

void FakeServer::run_follow_up_work() { clock_.advance(std::chrono::milliseconds(0)); }

}  // namespace lancade::testing
