// Which handler answers a request.
#pragma once

#include <cstdint>
#include <functional>
#include <string>
#include <string_view>
#include <vector>

#include "http/fields.hpp"
#include "http/request.hpp"
#include "http/response.hpp"

namespace lancade::http {

/// Answers a request, or passes it on with `Response::next()`.
using Handler = std::function<Response(const Request&)>;

/// The methods a route can answer. A `get` route answers `HEAD` too.
enum class Method : std::uint8_t { get, post, put };

/// Picks the handler that answers each request, and adds the default headers to every answer.
class Router {
 public:
  /**
   * @brief Adds a header to every response that doesn't set its own.
   * @param name The header's name.
   * @param value Its value.
   */
  void default_header(std::string name, std::string value);

  /**
   * @brief Adds a handler that sees every request before the routes do, in the order added.
   * @param handler What answers a request, or passes it on with `Response::next()`.
   */
  void before(Handler handler);

  /**
   * @brief Adds a route.
   * @param method The method it answers.
   * @param pattern Its path, such as `/p/:key`.
   * @param handler What answers it.
   */
  void route(Method method, std::string_view pattern, Handler handler);

  /**
   * @brief Adds a route for `GET` and `HEAD`.
   * @param pattern Its path, such as `/p/:key`.
   * @param handler What answers it.
   */
  void get(std::string_view pattern, Handler handler);

  /**
   * @brief Adds a route for `POST`.
   * @param pattern Its path, such as `/api/players/join`.
   * @param handler What answers it.
   */
  void post(std::string_view pattern, Handler handler);

  /**
   * @brief Adds a route for `PUT`.
   * @param pattern Its path.
   * @param handler What answers it.
   */
  void put(std::string_view pattern, Handler handler);

  /**
   * @brief Sets what answers a request no route answered, wrong methods included. Without one,
   * or when it passes too, the answer is a 404 `Not found`.
   * @param handler What answers it.
   */
  void fallback(Handler handler);

  /**
   * @brief Answers a request. A handler that throws gets 500 `internal_error`.
   * @param request The request; the matched route's parameters are added to it.
   * @return The response, with the default headers.
   */
  [[nodiscard]] Response answer(Request& request) const;

  /**
   * @brief Answers with a JSON error, as for a body the connection couldn't read.
   * @param status The status code.
   * @param error The error code, such as `body_too_large`.
   * @return The response, with the default headers.
   */
  [[nodiscard]] Response refuse(int status, std::string_view error) const;

 private:
  /// A route: what it answers and who answers it.
  struct Route {
    Method method;
    /// The pattern's segments: `/p/:key` is `p` and `:key`.
    std::vector<std::string> segments;
    Handler handler;
  };

  /**
   * @brief Picks the response, before the default headers are added.
   * @param request The request.
   * @return The response.
   */
  [[nodiscard]] Response respond(Request& request) const;

  /**
   * @brief Adds the default headers a response doesn't set itself.
   * @param response The response.
   * @return It, with them.
   */
  [[nodiscard]] Response with_defaults(Response response) const;

  Fields defaults_;
  std::vector<Handler> before_;
  std::vector<Route> routes_;
  Handler fallback_;
};

}  // namespace lancade::http
