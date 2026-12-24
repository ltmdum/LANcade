// Percent-encoding.
#include "http/uri.hpp"

#include <catch2/catch_test_macros.hpp>

namespace lancade::http {
namespace {

TEST_CASE("Encoding a URI component keeps what encodeURIComponent keeps, and escapes the rest") {
  CHECK(encode_component("Az09-_.!~*'()") == "Az09-_.!~*'()");
  CHECK(encode_component("Zoë & Bo/?#%") == "Zo%C3%AB%20%26%20Bo%2F%3F%23%25");
}

}  // namespace
}  // namespace lancade::http
