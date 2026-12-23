#include "http/router.hpp"

#include <algorithm>
#include <cstddef>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "http/uri.hpp"

namespace lancade::http {
namespace {

/**
 * @brief Splits a route's pattern into its segments.
 * @param pattern The pattern, such as `/p/:key`.
 * @return Its segments, such as `p` and `:key`; none for `/`.
 */
std::vector<std::string> segments_of(std::string_view pattern) {
  std::vector<std::string> segments;
  for (std::size_t at = 1; at <= pattern.size();) {
    const std::size_t end = std::min(pattern.find('/', at), pattern.size());
    if (end > at) {
      segments.emplace_back(pattern.substr(at, end - at));
    }
    at = end + 1;
  }
  return segments;
}

/**
 * @brief Matches a path to a route's segments as Express does: ignoring case, with or without
 * one trailing slash, a `:name` segment taking one or more characters other than `/`.
 * @param segments The route's segments.
 * @param path The request's path, not decoded.
 * @return The route's parameters, percent-decoded, or nullopt when the path doesn't match.
 * @throws std::invalid_argument When a parameter's escapes are malformed, as Express fails.
 */
std::optional<Fields> match(const std::vector<std::string>& segments, std::string_view path) {
  Fields params;
  std::size_t at = 0;
  for (const std::string& segment : segments) {
    if (at >= path.size() || path[at] != '/') {
      return std::nullopt;
    }
    const std::size_t end = std::min(path.find('/', at + 1), path.size());
    const std::string_view part = path.substr(at + 1, end - at - 1);
    if (!segment.starts_with(':')) {
      if (!same_name(segment, part)) {
        return std::nullopt;
      }
    } else if (part.empty()) {
      return std::nullopt;
    } else {
      auto decoded = decode_component(part);
      if (!decoded) {
        throw std::invalid_argument("A route parameter is malformed");
      }
      params.emplace_back(segment.substr(1), std::move(*decoded));
    }
    at = end;
  }
  const std::string_view rest = path.substr(at);
  return rest.empty() || rest == "/" ? std::optional(std::move(params)) : std::nullopt;
}

/**
 * @brief Whether a route for a method answers a request's method: `get` answers `HEAD` too.
 * @param method The route's method.
 * @param requested The request's method.
 * @return True when it does.
 */
bool answers(Method method, std::string_view requested) {
  switch (method) {
    case Method::get:
      return requested == "GET" || requested == "HEAD";
    case Method::post:
      return requested == "POST";
    case Method::put:
      return requested == "PUT";
  }
  return false;
}

}  // namespace

void Router::default_header(std::string name, std::string value) {
  defaults_.emplace_back(std::move(name), std::move(value));
}

void Router::before(Handler handler) { before_.push_back(std::move(handler)); }

void Router::route(Method method, std::string_view pattern, Handler handler) {
  routes_.push_back({method, segments_of(pattern), std::move(handler)});
}

void Router::get(std::string_view pattern, Handler handler) {
  route(Method::get, pattern, std::move(handler));
}

void Router::post(std::string_view pattern, Handler handler) {
  route(Method::post, pattern, std::move(handler));
}

void Router::put(std::string_view pattern, Handler handler) {
  route(Method::put, pattern, std::move(handler));
}

void Router::fallback(Handler handler) { fallback_ = std::move(handler); }

Response Router::answer(Request& request) const {
  try {
    return with_defaults(respond(request));
  } catch (...) {
    // As Express's error handler: never the error itself, which could leak a path.
    return refuse(500, "internal_error");
  }
}

Response Router::refuse(int status, std::string_view error) const {
  return with_defaults(Response::json(status, {{"error", error}}));
}

Response Router::with_defaults(Response response) const {
  for (const auto& [name, value] : defaults_) {
    if (!find_field(response.headers(), name)) {
      response.header(name, value);
    }
  }
  return response;
}

Response Router::respond(Request& request) const {
  for (const Handler& handler : before_) {
    Response response = handler(request);
    if (!response.is_next()) {
      return response;
    }
  }
  for (const Route& route : routes_) {
    if (!answers(route.method, request.method())) {
      continue;
    }
    auto params = match(route.segments, request.path());
    if (!params) {
      continue;
    }
    request.params_ = std::move(*params);
    Response response = route.handler(request);
    if (!response.is_next()) {
      return response;
    }
  }
  request.params_.clear();
  if (fallback_) {
    Response response = fallback_(request);
    if (!response.is_next()) {
      return response;
    }
  }
  return Response::text(404, "Not found");
}

}  // namespace lancade::http
