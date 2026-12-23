#include "server/fake-settings.hpp"

#include <optional>
#include <string>
#include <string_view>
#include <utility>

#include "server/settings.hpp"

namespace lancade::testing {

SettingLookup fake_settings(SettingTable table) {
  return [table = std::move(table)](std::string_view name) -> std::optional<std::string> {
    const auto found = table.find(name);
    return found == table.end() ? std::nullopt : std::optional(found->second);
  };
}

}  // namespace lancade::testing
