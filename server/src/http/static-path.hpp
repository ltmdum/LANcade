// Which file a request names in a static folder.
#pragma once

#include <optional>
#include <string>
#include <string_view>

namespace lancade::http {

/**
 * @brief The file a path below a static folder names. Each segment is percent-decoded alone;
 * one that is empty, starts with `.` (`..`, a dotfile), or holds `/`, `\`, `:` or NUL is
 * refused, so the file is always inside the folder, never a dotfile and never the folder.
 * @param folder The folder.
 * @param rest The request's path below the folder's own, such as `/games/quickfire.html`, not
 * decoded.
 * @return The file's path, or nullopt when the path is refused.
 */
[[nodiscard]] std::optional<std::string> static_file_path(std::string_view folder,
                                                          std::string_view rest);

}  // namespace lancade::http
