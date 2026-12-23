#include "http/static-path.hpp"

#include <optional>
#include <string>
#include <string_view>

#include "http/text.hpp"
#include "http/uri.hpp"

namespace lancade::http {

std::optional<std::string> static_file_path(std::string_view folder, std::string_view rest) {
  if (!rest.starts_with('/')) {
    return std::nullopt;
  }
  // `:` too: on Windows it names a drive or a file's hidden stream.
  constexpr std::string_view kRefused("/\\:\0", 4);
  std::string path(folder);
  for (const std::string_view part : split(rest.substr(1), '/')) {
    const auto segment = decode_component(part);
    if (!segment || segment->empty() || segment->starts_with('.') ||
        segment->find_first_of(kRefused) != std::string::npos) {
      return std::nullopt;
    }
    path += '/';
    path += *segment;
  }
  return path;
}

}  // namespace lancade::http
