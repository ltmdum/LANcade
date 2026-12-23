// Where the desktop program finds the frontend, word lists, guides and games config.
#include "desktop/root-folder.hpp"

#include <catch2/catch_test_macros.hpp>
#include <chrono>
#include <filesystem>
#include <fstream>
#include <string>
#include <system_error>

namespace lancade {
namespace {

namespace fs = std::filesystem;

TEST_CASE("The root folder is the nearest at or above the start that holds games.config.json") {
  const fs::path outer =
      fs::temp_directory_path() /
      ("lancade-root-" +
       std::to_string(std::chrono::steady_clock::now().time_since_epoch().count()));
  const fs::path inner = outer / "inner";
  fs::create_directories(inner / "build" / "desktop");
  fs::create_directories(outer / "elsewhere");
  std::ofstream(outer / "games.config.json") << "{}";
  std::ofstream(inner / "games.config.json") << "{}";

  CHECK(find_root_folder(inner / "build" / "desktop") == inner);
  CHECK(find_root_folder(inner) == inner);
  CHECK(find_root_folder(outer / "elsewhere") == outer);
  CHECK_FALSE(find_root_folder(fs::temp_directory_path()));

  std::error_code ignored;
  fs::remove_all(outer, ignored);
}

TEST_CASE("The program's own path is found without its command line") {
  CHECK(executable_path("").stem() == "lancade_tests");
}

}  // namespace
}  // namespace lancade
