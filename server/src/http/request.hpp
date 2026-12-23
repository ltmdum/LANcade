// A request as a handler sees it.
#pragma once

#include <nlohmann/json.hpp>
#include <optional>
#include <string>
#include <string_view>

#include "http/fields.hpp"

namespace lancade::http {

/// A request as a handler sees it: read-only while the handler runs. The connection fills it in
/// and the router adds the matched route's parameters.
class Request {
 public:
  /**
   * @brief The method, in upper case, such as `GET`, `HEAD` or `POST`.
   * @return The method.
   */
  [[nodiscard]] const std::string& method() const;

  /**
   * @brief The path, before any query string, as sent: not percent-decoded.
   * @return The path.
   */
  [[nodiscard]] std::string_view path() const;

  /**
   * @brief The address of the device that sent it.
   * @return The address, as Asio writes it.
   */
  [[nodiscard]] const std::string& client_ip() const;

  /**
   * @brief A `:name` segment of the route that matched, percent-decoded.
   * @param name The parameter's name, without the colon.
   * @return Its value, or empty when the route has no such parameter.
   */
  [[nodiscard]] std::string_view param(std::string_view name) const;

  /**
   * @brief A header's first value, by case-insensitive name.
   * @param name The header's name.
   * @return Its value, or empty when it wasn't sent.
   */
  [[nodiscard]] std::string_view header(std::string_view name) const;

  /**
   * @brief A query-string value, read as Express's query parser reads it: `+` is a space, and
   * `%XX` escapes are decoded unless malformed.
   * @param name The name.
   * @return Its value, or nullopt when the name is missing, repeated or bracketed (`key[]`,
   * `key[a]`), which Express reads as something other than a string.
   */
  [[nodiscard]] std::optional<std::string> query(std::string_view name) const;

  /**
   * @brief The body.
   * @return The JSON object or array sent as `application/json`, or `{}` for any other body.
   */
  [[nodiscard]] const nlohmann::ordered_json& body() const;

 private:
  friend class Connection;
  friend class Router;

  std::string method_;
  std::string target_;
  std::string client_ip_;
  Fields headers_;
  Fields params_;
  nlohmann::ordered_json body_ = nlohmann::ordered_json::object();
};

}  // namespace lancade::http
