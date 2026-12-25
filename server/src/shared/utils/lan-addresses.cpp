#include "shared/utils/lan-addresses.hpp"

#include <algorithm>
#include <cctype>
#include <initializer_list>
#include <string>
#include <string_view>
#include <vector>

#include "shared/utils/lan-address.hpp"

namespace lancade {
namespace {

/// Mobile data and VPN interfaces. Their addresses can be private (a carrier's or a VPN's `10.x`)
/// while reaching strangers on the same carrier or VPN, so the server never listens on them.
/// `const`, not `constexpr`: MSVC rejects a `constexpr` initializer_list here.
const std::initializer_list<std::string_view> kOffNetwork = {
    "pdp_ip", "rmnet", "ccmni", "wwan", "ppp", "utun", "ipsec", "tun", "wg", "tailscale", "zt"};

/// Virtual and container networks: allowed (nothing outside the computer reaches them) but last.
const std::initializer_list<std::string_view> kVirtual = {"docker", "br-", "veth", "virbr", "tap"};

/// An address the server may listen on, and how likely players can reach it.
struct Candidate {
  std::string address;
  int score = 0;
};

/**
 * @brief Whether a name starts with any of some prefixes.
 * @param name The name.
 * @param prefixes The prefixes.
 * @return True when one matches.
 */
bool starts_with_any(std::string_view name, std::initializer_list<std::string_view> prefixes) {
  return std::ranges::any_of(prefixes,
                             [name](std::string_view prefix) { return name.starts_with(prefix); });
}

/**
 * @brief Whether a name has a decimal digit at a position.
 * @param name The name.
 * @param at The position.
 * @return True when it does.
 */
bool digit_at(std::string_view name, std::size_t at) {
  return at < name.size() && std::isdigit(static_cast<unsigned char>(name[at])) != 0;
}

/**
 * @brief Whether an interface is the phone's own hotspot (iPhone `bridge100`, Android `ap0`,
 * `swlan0`, `softap0`), which players join.
 * @param name The interface's lowercased name.
 * @return True when it is.
 */
bool is_hotspot(std::string_view name) {
  return name.starts_with("bridge100") || (name.starts_with("ap") && digit_at(name, 2)) ||
         starts_with_any(name, {"swlan", "softap"});
}

/**
 * @brief Scores the kind of interface: Wi-Fi, Ethernet or a virtual network.
 * @param name The interface's lowercased name.
 * @return The score.
 */
int score_kind(std::string_view name) {
  int score = 0;
  if (starts_with_any(name, {"wlan", "wlp", "wifi", "wi-fi"}) || name == "en0") {
    score += 40;
  } else if (starts_with_any(name, {"eth", "enp"}) ||
             (name.starts_with("en") && digit_at(name, 2) && name[2] != '0')) {
    score += 30;
  }
  if (starts_with_any(name, kVirtual)) {
    score -= 50;
  }
  return score;
}

/**
 * @brief Scores a local interface, so the address players can most likely reach sorts first.
 * @param name The interface's lowercased name.
 * @param address Its IPv4 address.
 * @return The score; higher is better.
 */
int score_lan_interface(std::string_view name, std::string_view address) {
  // A hotspot is what players connect to; its address always ends in .1.
  if (is_hotspot(name)) {
    return 100;
  }
  int score = score_kind(name);
  // 192.168.x.x is the most common home network range.
  if (address.starts_with("192.168.")) {
    score += 20;
  } else if (address.starts_with("10.")) {
    score += 5;
  }
  // Addresses ending in .1 are usually the router, not this computer.
  if (address.ends_with(".1")) {
    score -= 15;
  }
  return score;
}

/**
 * @brief Lowercases ASCII text.
 * @param text The text.
 * @return It, lowercased.
 */
std::string lowercase(std::string text) {
  std::ranges::transform(text, text.begin(),
                         [](unsigned char letter) { return std::tolower(letter); });
  return text;
}

}  // namespace

std::vector<std::string> choose_lan_addresses(const NetworkInterfaces& interfaces) {
  std::vector<Candidate> candidates;
  for (const auto& interface : interfaces) {
    const std::string name = lowercase(interface.name);
    if (starts_with_any(name, kOffNetwork)) {
      continue;
    }
    for (const auto& entry : interface.addresses) {
      if (entry.ipv4 && !entry.internal && is_lan_address(entry.address)) {
        candidates.push_back({entry.address, score_lan_interface(name, entry.address)});
      }
    }
  }
  std::ranges::stable_sort(candidates, std::ranges::greater{}, &Candidate::score);
  std::vector<std::string> addresses;
  for (const auto& candidate : candidates) {
    if (std::ranges::find(addresses, candidate.address) == addresses.end()) {
      addresses.push_back(candidate.address);
    }
  }
  return addresses;
}

}  // namespace lancade
