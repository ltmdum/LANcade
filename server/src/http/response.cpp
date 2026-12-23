#include "http/response.hpp"

#include <algorithm>
#include <array>
#include <memory>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>

namespace lancade::http {
namespace {

/// The reason phrase written after each status code the server sends.
constexpr std::array<std::pair<int, std::string_view>, 19> kReasons{{
    {200, "OK"},
    {204, "No Content"},
    {206, "Partial Content"},
    {302, "Found"},
    {304, "Not Modified"},
    {400, "Bad Request"},
    {401, "Unauthorized"},
    {403, "Forbidden"},
    {404, "Not Found"},
    {408, "Request Timeout"},
    {409, "Conflict"},
    {410, "Gone"},
    {413, "Payload Too Large"},
    {415, "Unsupported Media Type"},
    {416, "Range Not Satisfiable"},
    {429, "Too Many Requests"},
    {431, "Request Header Fields Too Large"},
    {500, "Internal Server Error"},
    {503, "Service Unavailable"},
}};

}  // namespace

std::string_view reason_phrase(int status) {
  const auto* found = std::ranges::find(kReasons, status, &std::pair<int, std::string_view>::first);
  if (found == kReasons.end()) {
    throw std::invalid_argument("No reason phrase for status " + std::to_string(status));
  }
  return found->second;
}

Response::Response(Kind kind, int status, std::string body)
    : kind_(kind), status_(status), body_(std::move(body)) {
  if (kind == Kind::answer) {
    (void)reason_phrase(status);
  }
}

Response Response::json(int status, const nlohmann::ordered_json& body) {
  // Replace bad UTF-8 rather than throw: a body is always sent.
  Response response(Kind::answer, status,
                    body.dump(-1, ' ', false, nlohmann::ordered_json::error_handler_t::replace));
  return std::move(response.header("Content-Type", "application/json; charset=utf-8"));
}

Response Response::error(int status, std::string_view code) {
  return json(status, {{"error", code}});
}

Response Response::text(int status, std::string body) {
  Response response(Kind::answer, status, std::move(body));
  return std::move(response.header("Content-Type", "text/html; charset=utf-8"));
}

Response Response::empty(int status) { return {Kind::answer, status, ""}; }

Response Response::redirect(std::string_view location) {
  Response response(Kind::answer, 302, "Found. Redirecting to " + std::string(location));
  response.header("Location", location);
  return std::move(response.header("Content-Type", "text/plain; charset=utf-8"));
}

Response Response::streamed(int status, std::shared_ptr<BodySource> body) {
  Response response(Kind::answer, status, "");
  response.source_ = std::move(body);
  return response;
}

Response Response::next() { return {Kind::next, 0, ""}; }

Response& Response::header(std::string_view name, std::string_view value) & {
  constexpr std::string_view kLineBreaking("\r\n\0", 3);
  if (name.find_first_of(kLineBreaking) != std::string_view::npos ||
      value.find_first_of(kLineBreaking) != std::string_view::npos) {
    throw std::invalid_argument("A header can't hold a line break or NUL");
  }
  const auto same = std::ranges::find_if(
      headers_, [name](const auto& field) { return same_name(field.first, name); });
  if (same == headers_.end()) {
    headers_.emplace_back(name, value);
  } else {
    same->second = value;
  }
  return *this;
}

Response&& Response::header(std::string_view name, std::string_view value) && {
  return std::move(header(name, value));
}

int Response::status() const { return status_; }

bool Response::is_next() const { return kind_ == Kind::next; }

const Fields& Response::headers() const { return headers_; }

const std::string& Response::body() const { return body_; }

const std::shared_ptr<BodySource>& Response::source() const { return source_; }

}  // namespace lancade::http
