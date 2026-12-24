// Whether a word can be spelled from letter tiles.
#include "shared/utils/word-letters.hpp"

#include <catch2/catch_test_macros.hpp>
#include <string>
#include <vector>

namespace lancade {
namespace {

const std::vector<std::string> kTiles{"N", "O", "T", "E", "B", "O", "O", "K", "S"};

TEST_CASE("can_form_word_from_tiles accepts a word the tiles spell, in any case") {
  CHECK(can_form_word_from_tiles("NOTE", kTiles));
  CHECK(can_form_word_from_tiles(" note ", kTiles));
  CHECK(can_form_word_from_tiles("BOO", kTiles));
  CHECK(can_form_word_from_tiles("ON", {" o", "n", "", "xy"}));
}

TEST_CASE("can_form_word_from_tiles uses each tile at most once") {
  CHECK_FALSE(can_form_word_from_tiles("TT", kTiles));
}

TEST_CASE("can_form_word_from_tiles refuses letters no tile has, and anything but letters") {
  CHECK_FALSE(can_form_word_from_tiles("ZONE", kTiles));
  CHECK_FALSE(can_form_word_from_tiles("", kTiles));
  CHECK_FALSE(can_form_word_from_tiles("NO-TE", kTiles));
}

}  // namespace
}  // namespace lancade
