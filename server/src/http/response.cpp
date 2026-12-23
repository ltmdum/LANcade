#include "http/response.hpp"

#include <algorithm>
#include <memory>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>

namespace lancade::http {

Response::Response(int status, std::string body) : status_(status), body_(std::move(body)) {}

Response Response::json(int status, const nlohmann::ordered_json& body) {
  // Replace bad UTF-8 rather than throw: a body is always sent.
  Response response(status,
                    body.dump(-1, ' ', false, nlohmann::ordered_json::error_handler_t::replace));
  return std::move(response.header("Content-Type", "application/json; charset=utf-8"));
}

Response Response::text(int status, std::string body) {
  Response response(status, std::move(body));
  return std::move(response.header("Content-Type", "text/html; charset=utf-8"));
}

Response Response::empty(int status) { return {status, ""}; }

Response Response::redirect(std::string_view location) {
  Response response(302, "Found. Redirecting to " + std::string(location));
  response.header("Location", location);
  return std::move(response.header("Content-Type", "text/plain; charset=utf-8"));
}

Response Response::streamed(int status, std::shared_ptr<BodySource> body) {
  Response response(status, "");
  response.source_ = std::move(body);
  return response;
}

Response Response::next() { return {0, ""}; }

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

bool Response::is_next() const { return status_ == 0; }

const Fields& Response::headers() const { return headers_; }

const std::string& Response::body() const { return body_; }

const std::shared_ptr<BodySource>& Response::source() const { return source_; }

}  // namespace lancade::http
