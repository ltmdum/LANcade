// Which handler answers a request.
#pragma once

#include <cstdint>
#include <functional>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "http/fields.hpp"
#include "http/request.hpp"
#include "http/response.hpp"

namespace lancade::http {

class FileSource;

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
   * @brief Adds a static folder for `GET` and `HEAD`, as Express's `static` with no index and no
   * redirect: `prefix/x` sends the folder's file `x`. A missing file passes the request on, as
   * does a path that leaves the folder or names a dotfile or a folder.
   * @param prefix The folder's path, such as `/assets`.
   * @param source Where its files are read. It must outlive the router.
   * @param folder The folder, such as `frontend/dist/assets`.
   */
  void files(std::string_view prefix, const FileSource& source, std::string folder);

  /**
   * @brief Adds a router that answers every method at the paths below a prefix, as Express's
   * `app.use(prefix, router)`: its routes match the path below the prefix (`Request::path()`
   * stays whole), its default headers come before this router's, and when it passes, this
   * router goes on.
   * @param prefix Its path, such as `/docs`.
   * @param inner The router.
   */
  void mount(std::string_view prefix, Router inner);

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
    /// The method it answers, or nullopt for every method.
    std::optional<Method> method;
    /// The pattern's segments: `/p/:key` is `p` and `:key`.
    std::vector<std::string> segments;
    /// Whether it answers the paths below its own too, as a folder does.
    bool prefix = false;
    /// What answers it, given the rest of the path below a prefix route's own.
    std::function<Response(Request&, std::string_view)> handler;
  };

  /**
   * @brief Picks the response, before the default headers are added.
   * @param request The request.
   * @param path The path to match: the request's, or what lies below a mount's prefix.
   * @return The response, or `next()` when nothing here answers.
   */
  [[nodiscard]] Response respond(Request& request, std::string_view path) const;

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
