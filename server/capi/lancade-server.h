// The C interface to the LANcade server, for programs that can't call C++, such as an app's Swift
// and Kotlin. Each server runs on a thread of its own. Strings are UTF-8 and NUL-terminated.
#pragma once

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/// A server the C interface started, which only `lancade_server_stop` takes.
struct lancade_server;

/// A setting, by its environment variable name, such as `PORT` and `3000`.
struct lancade_setting {
  /// Its name.
  const char* name;
  /// Its value; an empty value counts as unset.
  const char* value;
};

/// What a server tells the program that started it. Each callback is called on the server's
/// thread, with `context` first, and any may be NULL. The strings it gets last until it returns.
struct lancade_callbacks {
  /// Passed to each callback as it is, such as the object that forwards the events.
  void* context;
  /// Once it listens: the address and port it listens on, and the invite links.
  void (*started)(void* context, const char* address, uint16_t port, const char* player_url,
                  const char* game_master_url);
  /// Each log message: its level, `info`, `warn` or `error`, and one line with no newline.
  void (*log)(void* context, const char* level, const char* message);
  /// Last, exactly once per start: an empty string for a requested stop, otherwise the error. A
  /// bad setting, a bad games config or a port in use calls it without `started`.
  void (*stopped)(void* context, const char* error);
};

/**
 * @brief Starts a server on a new thread, and returns at once. Each server has its own links
 * and a fresh session.
 * @param settings Its settings, copied before it returns. A name given twice takes its last value.
 * @param setting_count How many settings.
 * @param callbacks What it tells the caller. Their `context` must stay valid until `stopped`
 * returns.
 * @return The server, which `lancade_server_stop` must free, even once it has stopped by itself.
 */
struct lancade_server* lancade_server_start(const struct lancade_setting* settings,
                                            size_t setting_count,
                                            struct lancade_callbacks callbacks);

/**
 * @brief Stops a server and frees it, from any thread. From another thread, it first waits for
 * the server's thread to end, so `stopped` has returned. From the server's own, such as inside a
 * callback, it can't wait: it returns at once, and that thread frees the server after `stopped`.
 * @param server The server, which the caller can't use once it returns.
 */
void lancade_server_stop(struct lancade_server* server);

/**
 * @brief Every game the server is built with, locked or not, so a program can show them before
 * any server starts.
 * @return The catalogue as JSON (`CatalogueResponse`), which the caller frees with
 * `lancade_free_string`.
 */
char* lancade_catalogue(void);

/**
 * @brief Frees a string the C interface returned.
 * @param string The string, or NULL to do nothing.
 */
void lancade_free_string(char* string);

#ifdef __cplusplus
}
#endif
