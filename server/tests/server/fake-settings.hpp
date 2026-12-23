// Settings from a table, as a host program reads them from its environment.
#pragma once

#include <functional>
#include <map>
#include <string>

#include "server/settings.hpp"

namespace lancade::testing {

/// The settings that are set, by name.
using SettingTable = std::map<std::string, std::string, std::less<>>;

/**
 * @brief A lookup that reads settings from a table.
 * @param table The settings that are set.
 * @return The lookup.
 */
[[nodiscard]] SettingLookup fake_settings(SettingTable table);

}  // namespace lancade::testing
