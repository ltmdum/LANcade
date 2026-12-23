// fuzz_conditional: If-None-Match lists and HTTP dates. The input is three lines: a date, an
// `If-None-Match` list, where `{etag}` stands for the file's ETag and no other item can name it,
// and an `If-Modified-Since` date. Any date that parses formats and parses back to the same
// value, and a file is answered 304 exactly when the headers sent say the copy is fresh.
#include <chrono>
#include <cstddef>
#include <cstdint>
#include <format>
#include <string>
#include <string_view>

#include "fake-files.hpp"
#include "http/conditional.hpp"
#include "http/request.hpp"
#include "http/response.hpp"
#include "http/router.hpp"
#include "support.hpp"

namespace lancade::fuzz {
namespace {

/// What stands for the file's ETag in the input's list.
constexpr std::string_view kEtag = "{etag}";

/**
 * @brief Checks that a date that parses formats and parses back to the same time, and that it
 * was written as `format_http_date` writes it but for, perhaps, its day's name.
 * @param text The date.
 */
void check_round_trip(std::string_view text) {
  const auto time = http::parse_http_date(text);
  if (!time) {
    return;
  }
  const std::string written = http::format_http_date(*time);
  require(http::parse_http_date(written) == time, "a date that parses formats and parses back");
  require(written.substr(3) == text.substr(3), "a date parses as written but for its day's name");
}

/**
 * @brief A header value as the router sees it: without the spaces and tabs at its ends.
 * @param value The value sent.
 * @return It trimmed.
 */
std::string_view trimmed(std::string_view value) {
  const std::size_t start = value.find_first_not_of(" \t");
  return start == std::string_view::npos
             ? std::string_view()
             : value.substr(start, value.find_last_not_of(" \t") - start + 1);
}

/**
 * @brief Whether part of a list is a whole item: only spaces lie between it and the commas or
 * ends around it, as `fresh` splits the list.
 * @param list The list, trimmed.
 * @param start Where the part starts.
 * @param end Where it ends.
 * @return True when it is a whole item.
 */
bool whole_item(std::string_view list, std::size_t start, std::size_t end) {
  const std::size_t left =
      start == 0 ? std::string_view::npos : list.find_last_not_of(' ', start - 1);
  const std::size_t right = list.find_first_not_of(' ', end);
  return (left == std::string_view::npos || list[left] == ',') &&
         (right == std::string_view::npos || list[right] == ',');
}

/**
 * @brief Whether a list names the file: it is `*`, or an item is `{etag}`, or `W/{etag}`, which
 * `fresh` also takes for the ETag.
 * @param list The list, trimmed.
 * @return True when it names the file.
 */
bool names_file(std::string_view list) {
  if (list == "*") {
    return true;
  }
  for (std::size_t at = list.find(kEtag); at != std::string_view::npos;
       at = list.find(kEtag, at + 1)) {
    const std::size_t end = at + kEtag.size();
    if (whole_item(list, at, end) ||
        (at >= 2 && list.substr(at - 2, 2) == "W/" && whole_item(list, at - 2, end))) {
      return true;
    }
  }
  return false;
}

/**
 * @brief Whether the client's copy is fresh, by the rules `fresh` states.
 * @param list The `If-None-Match` list, trimmed, before `{etag}` is replaced.
 * @param since The `If-Modified-Since` date, trimmed.
 * @param modified When the file changed.
 * @return True when a 304 answers.
 */
bool expect_fresh(std::string_view list, std::string_view since,
                  std::chrono::sys_seconds modified) {
  const auto date = http::parse_http_date(since);
  return (!list.empty() || !since.empty()) && (list.empty() || names_file(list)) &&
         (since.empty() || (date && *date >= modified));
}

/**
 * @brief Writes a list's `{etag}`s as the file's ETag.
 * @param list The list.
 * @param etag The ETag.
 * @return The list as sent.
 */
std::string with_etag(std::string_view list, std::string_view etag) {
  std::string sent;
  for (std::size_t at = 0; at <= list.size();) {
    const std::size_t found = list.find(kEtag, at);
    sent += list.substr(at, found - at);
    if (found == std::string_view::npos) {
      break;
    }
    sent += etag;
    at = found + kEtag.size();
  }
  return sent;
}

}  // namespace
}  // namespace lancade::fuzz

/**
 * @brief Checks the input's date, then asks for a file with its conditional headers.
 * @param data The input.
 * @param size Its length.
 * @return 0.
 */
extern "C" int LLVMFuzzerTestOneInput(const std::uint8_t* data, std::size_t size) {
  using namespace lancade;
  std::string_view input = fuzz::as_text(data, size);
  fuzz::check_round_trip(fuzz::next_line(input));
  std::string list = fuzz::header_value(fuzz::next_line(input));
  std::erase(list, '"');
  const std::string since = fuzz::header_value(fuzz::next_line(input));

  http::testing::FakeFiles files;
  files.add("/site/page.html", "page");
  http::Router router;
  router.get("/page.html", [&files](const http::Request& request) {
    return http::Response::file(request, files, "/site/page.html");
  });
  const std::string etag = http::testing::header(fuzz::exchange(router, "/page.html", ""), "ETag");
  const fuzz::Reply reply =
      fuzz::exchange(router, "/page.html",
                     std::format("If-None-Match: {}\r\nIf-Modified-Since: {}\r\n",
                                 fuzz::with_etag(list, etag), since));
  const bool fresh =
      fuzz::expect_fresh(fuzz::trimmed(list), fuzz::trimmed(since),
                         std::chrono::floor<std::chrono::seconds>(http::testing::kModified));
  fuzz::require(reply.status == (fresh ? 304 : 200),
                "a file is answered 304 exactly when the client's copy is fresh");
  return 0;
}
