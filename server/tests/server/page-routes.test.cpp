// What browsers load: the built frontend and the invite links, then the 404s.
#include "server/page-routes.hpp"

#include <catch2/catch_test_macros.hpp>
#include <filesystem>
#include <string>
#include <string_view>

#include "http/fake-client.hpp"
#include "http/router.hpp"
#include "server/context.hpp"
#include "server/log.hpp"
#include "server/settings.hpp"
#include "temporary-folder.hpp"
#include "test-host/virtual-clock.hpp"

namespace lancade {
namespace {

using http::testing::FakeClient;
using http::testing::header;
using http::testing::raw_request;
using http::testing::reply;

/// The built frontend's page.
constexpr const char* kPage = "<!doctype html><title>LANcade</title>";

/**
 * @brief Settings with 8-character keys and a built frontend's folder.
 * @param static_dir The folder, or empty for none.
 * @return Them.
 */
ServerSettings settings_for(const std::string& static_dir) {
  ServerSettings settings;
  settings.key_length = 8;
  settings.static_dir = static_dir;
  return settings;
}

/// A server's page routes and 404s, over a built frontend in a folder of its own: its page, a
/// script, a root file and a file that isn't one.
class Pages {
 public:
  /**
   * @brief The routes.
   * @param built Whether `STATIC_DIR` names the built frontend; otherwise it is empty.
   */
  explicit Pages(bool built = true)
      : context_(settings_for(built ? frontend_.path() : ""), clock_,
                 [](LogLevel /*level*/, std::string_view /*message*/) {}) {
    std::filesystem::create_directory(frontend_.file("assets"));
    frontend_.write("index.html", kPage);
    frontend_.write("assets/app.js", "run()");
    frontend_.write("favicon.png", "png");
    frontend_.write("notes.txt", "private");
    register_page_routes(router_, context_);
    register_fallbacks(router_, context_);
  }

  /**
   * @brief Sends `GET` for a path, and parses the answer.
   * @param path The path.
   * @return The answer.
   */
  http::testing::Reply get(const std::string& path) {
    FakeClient client(router_);
    return reply(client.send(raw_request("GET " + path + " HTTP/1.1")));
  }

  /**
   * @brief The server's context, for its keys and Game Master role.
   * @return It.
   */
  [[nodiscard]] ServerContext& context() { return context_; }

 private:
  testing::TemporaryFolder frontend_;
  VirtualClock clock_{kClockStart};
  ServerContext context_;
  http::Router router_;
};

TEST_CASE("The landing pages and invite links answer with the built frontend's page") {
  Pages pages;

  for (const auto* path : {"/", "/gm", "/p/ABCDEFGH", "/gm/ABCDEFGH"}) {
    INFO(path);
    const auto answer = pages.get(path);
    CHECK(answer.status == 200);
    CHECK(header(answer, "Content-Type") == "text/html; charset=UTF-8");
    CHECK(answer.body == kPage);
  }
}

TEST_CASE("An invite link with a wrong key counts against the device, until it is refused") {
  Pages pages;
  const std::string player_link = "/p/" + pages.context().player_key();
  const std::string game_master_link = "/gm/" + pages.context().game_master_role().key();

  for (int i = 0; i < 9; ++i) {
    CHECK(pages.get(player_link).status == 200);
    CHECK(pages.get(game_master_link).status == 200);
    CHECK(pages.get("/p/WRONGKEY").status == 200);
  }
  // The player key doesn't open the Game Master's link: the device's 10th wrong key.
  CHECK(pages.get("/gm/" + pages.context().player_key()).status == 200);

  const auto refused = pages.get(player_link);
  CHECK(refused.status == 429);
  CHECK(header(refused, "Retry-After") == "60");
  CHECK(pages.get(game_master_link).status == 429);
}

TEST_CASE("A Game Master link retired by a reset sends its device to the player link") {
  Pages pages;
  const std::string retired = pages.context().game_master_role().key();
  pages.context().game_master_role().reset();

  const auto answer = pages.get("/gm/" + retired);

  CHECK(answer.status == 302);
  CHECK(header(answer, "Location") == "/p/" + pages.context().player_key() + "?newGameMaster=");
}

TEST_CASE("Built files are served from /assets and the root files list, and no others") {
  Pages pages;

  CHECK(pages.get("/assets/app.js").body == "run()");
  CHECK(pages.get("/favicon.png").body == "png");
  CHECK(pages.get("/notes.txt").status == 404);
  CHECK(pages.get("/robots.txt").status == 404);
}

TEST_CASE("Without a built frontend, the pages are not found") {
  Pages pages(false);

  CHECK(pages.get("/").status == 404);
}

}  // namespace
}  // namespace lancade
