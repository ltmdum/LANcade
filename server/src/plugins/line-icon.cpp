#include "plugins/line-icon.hpp"

#include <string>
#include <string_view>

namespace lancade {

std::string line_icon(std::string_view shapes) {
  return R"(<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" )"
         R"(stroke="currentColor" stroke-width="1.8" stroke-linecap="round" )"
         R"(stroke-linejoin="round">)" +
         std::string(shapes) + "</svg>";
}

}  // namespace lancade
