#include "http/static-path.hpp"

#include <algorithm>
#include <cstddef>
#include <optional>
#include <string>
#include <string_view>

#include "http/uri.hpp"

namespace lancade::http {

std::optional<std::string> static_file_path(std::string_view folder, std::string_view rest) {
  if (!rest.starts_with('/')) {
    return std::nullopt;
  }
  // `:` too: on Windows it names a drive or a file's hidden stream.
  constexpr std::string_view kRefused("/\\:\0", 4);
  std::string path(folder);
  for (std::size_t at = 1; at <= rest.size();) {
    const std::size_t end = std::min(rest.find('/', at), rest.size());
    const auto segment = decode_component(rest.substr(at, end - at));
    if (!segment || segment->empty() || segment->starts_with('.') ||
        segment->find_first_of(kRefused) != std::string::npos) {
      return std::nullopt;
    }
    path += '/';
    path += *segment;
    at = end + 1;
  }
  return path;
}

}  // namespace lancade::http
