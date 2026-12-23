#include "http/request.hpp"

#include <algorithm>
#include <cstddef>
#include <optional>
#include <string>
#include <string_view>
#include <utility>

#include "http/uri.hpp"

namespace lancade::http {
namespace {

/**
 * @brief Decodes a query name or value as Express's query parser does: `+` is a space, then
 * escapes are decoded, or the whole is kept as sent when any is malformed.
 * @param text The name or value, as sent.
 * @return It decoded.
 */
std::string decode_query(std::string_view text) {
  std::string spaced(text);
  std::ranges::replace(spaced, '+', ' ');
  auto decoded = decode_component(spaced);
  return decoded ? std::move(*decoded) : spaced;
}

/**
 * @brief Splits a query part into its name and value as Express's query parser does: at a
 * `]=` when there is one, else at the first `=`.
 * @param part The part, such as `key=abc`.
 * @return The name and value, as sent; the value is empty without an `=`.
 */
std::pair<std::string_view, std::string_view> split_part(std::string_view part) {
  const std::size_t bracket = part.find("]=");
  const std::size_t equals = bracket == std::string_view::npos ? part.find('=') : bracket + 1;
  if (equals == std::string_view::npos) {
    return {part, {}};
  }
  return {part.substr(0, equals), part.substr(equals + 1)};
}

/**
 * @brief Where a decoded query name's first bracketed segment starts: a `[` closed by a `]`
 * with no bracket between, which makes the name an array or object to Express.
 * @param name The decoded name.
 * @return The segment's start, or npos when the name has none.
 */
std::size_t bracket_start(std::string_view name) {
  for (std::size_t open = name.find('['); open != std::string_view::npos;
       open = name.find('[', open + 1)) {
    const std::size_t next = name.find_first_of("[]", open + 1);
    if (next != std::string_view::npos && name[next] == ']') {
      return open;
    }
  }
  return std::string_view::npos;
}

}  // namespace

const std::string& Request::method() const { return method_; }

std::string_view Request::path() const {
  const std::string_view target = target_;
  return target.substr(0, target.find('?'));
}

const std::string& Request::client_ip() const { return client_ip_; }

std::string_view Request::param(std::string_view name) const {
  return find_field(params_, name).value_or("");
}

std::string_view Request::header(std::string_view name) const {
  return find_field(headers_, name).value_or("");
}

std::optional<std::string> Request::query(std::string_view name) const {
  const std::size_t question = target_.find('?');
  if (question == std::string::npos) {
    return std::nullopt;
  }
  const std::string_view query = std::string_view(target_).substr(question + 1);
  std::optional<std::string> found;
  bool not_a_string = false;
  for (std::size_t at = 0; at <= query.size();) {
    const std::size_t end = std::min(query.find('&', at), query.size());
    const auto [raw_name, raw_value] = split_part(query.substr(at, end - at));
    at = end + 1;
    const std::string decoded = decode_query(raw_name);
    const std::size_t bracket = bracket_start(decoded);
    if (decoded.substr(0, bracket) != name) {
      continue;
    }
    not_a_string = not_a_string || found || bracket != std::string::npos;
    found = decode_query(raw_value);
  }
  return not_a_string ? std::nullopt : found;
}

const nlohmann::ordered_json& Request::body() const { return body_; }

}  // namespace lancade::http
