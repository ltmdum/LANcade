#include "http/conditional.hpp"

#include <algorithm>
#include <array>
#include <chrono>
#include <cstddef>
#include <format>
#include <functional>
#include <optional>
#include <string>
#include <string_view>

namespace lancade::http {
namespace {

/// The days and months an HTTP date names, in English.
constexpr std::array<std::string_view, 7> kDays{"Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"};
constexpr std::array<std::string_view, 12> kMonths{"Jan", "Feb", "Mar", "Apr", "May", "Jun",
                                                   "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"};

/// The form of an HTTP date: `#` is a digit and `?` a letter of a day's or month's name.
constexpr std::string_view kDateForm = "???, ## ??? #### ##:##:## GMT";

/**
 * @brief Reads digits from a date that has its form.
 * @param text The date.
 * @param at Where the digits start.
 * @param count How many there are.
 * @return Their value.
 */
int number(std::string_view text, std::size_t at, std::size_t count) {
  int value = 0;
  for (const char digit : text.substr(at, count)) {
    value = value * 10 + (digit - '0');
  }
  return value;
}

/**
 * @brief Whether a date has the form of an HTTP date, with a day's and a month's name.
 * @param text The date.
 * @return True when it has.
 */
bool has_date_form(std::string_view text) {
  if (text.size() != kDateForm.size() ||
      std::ranges::find(kDays, text.substr(0, 3)) == kDays.end() ||
      std::ranges::find(kMonths, text.substr(8, 3)) == kMonths.end()) {
    return false;
  }
  return std::ranges::equal(text, kDateForm, [](char got, char form) {
    return form == '?' || (form == '#' ? got >= '0' && got <= '9' : got == form);
  });
}

/**
 * @brief Splits a comma-separated list, trimming the spaces around each item, as the `fresh`
 * module reads `If-None-Match`.
 * @param list The list.
 * @param visit Called with each item until it returns true.
 * @return True when a call returned true.
 */
bool any_item(std::string_view list, const std::function<bool(std::string_view)>& visit) {
  for (std::size_t at = 0; at <= list.size();) {
    const std::size_t end = std::min(list.find(',', at), list.size());
    std::string_view item = list.substr(at, end - at);
    item.remove_prefix(std::min(item.find_first_not_of(' '), item.size()));
    item = item.substr(0, item.find_last_not_of(' ') + 1);
    if (visit(item)) {
      return true;
    }
    at = end + 1;
  }
  return false;
}

/**
 * @brief Whether one HTTP date is no later than another, as Node compares `Date.parse` results:
 * false when either can't be read.
 * @param earlier The date that should be no later.
 * @param later The other.
 * @return True when both are read and the first is no later.
 */
bool no_later(std::string_view earlier, std::string_view later) {
  const auto first = parse_http_date(earlier);
  const auto second = parse_http_date(later);
  return first && second && *first <= *second;
}

}  // namespace

std::string format_http_date(std::chrono::sys_time<std::chrono::milliseconds> time) {
  // Without the `L` option, the names are the C locale's: English, as HTTP needs.
  return std::format("{:%a, %d %b %Y %H:%M:%S} GMT",
                     std::chrono::floor<std::chrono::seconds>(time));
}

std::optional<std::chrono::sys_seconds> parse_http_date(std::string_view text) {
  if (!has_date_form(text)) {
    return std::nullopt;
  }
  const auto month = std::ranges::find(kMonths, text.substr(8, 3)) - kMonths.begin() + 1;
  const std::chrono::year_month_day day{
      std::chrono::year{number(text, 12, 4)}, std::chrono::month{static_cast<unsigned>(month)},
      std::chrono::day{static_cast<unsigned>(number(text, 5, 2))}};
  const int hours = number(text, 17, 2);
  const int minutes = number(text, 20, 2);
  const int seconds = number(text, 23, 2);
  if (!day.ok() || hours > 23 || minutes > 59 || seconds > 59) {
    return std::nullopt;
  }
  return std::chrono::sys_days{day} + std::chrono::hours{hours} + std::chrono::minutes{minutes} +
         std::chrono::seconds{seconds};
}

bool fresh(const Request& request, std::string_view etag, std::string_view last_modified) {
  const std::string_view none_match = request.header("If-None-Match");
  const std::string_view modified_since = request.header("If-Modified-Since");
  if (none_match.empty() && modified_since.empty()) {
    return false;
  }
  const auto no_cache = [](std::string_view item) { return item == "no-cache"; };
  if (any_item(request.header("Cache-Control"), no_cache)) {
    return false;
  }
  const auto names_file = [etag](std::string_view tag) {
    return tag == etag || "W/" + std::string(tag) == etag || tag == "W/" + std::string(etag);
  };
  if (!none_match.empty() && none_match != "*" && !any_item(none_match, names_file)) {
    return false;
  }
  return modified_since.empty() || no_later(last_modified, modified_since);
}

bool range_fresh(const Request& request, std::string_view etag, std::string_view last_modified) {
  const std::string_view if_range = request.header("If-Range");
  if (if_range.empty()) {
    return true;
  }
  if (if_range.find('"') != std::string_view::npos) {
    return if_range.find(etag) != std::string_view::npos;
  }
  return no_later(last_modified, if_range);
}

}  // namespace lancade::http
