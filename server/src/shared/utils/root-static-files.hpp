// The files the frontend build publishes at the site root.
#pragma once

#include <array>
#include <string_view>

namespace lancade {

/// Files the frontend build publishes at the site root (from `frontend/public`). Requests for
/// anything else outside `/assets` count as failed access attempts, so every root file the page
/// loads must be listed here.
inline constexpr std::array<std::string_view, 6> kRootStaticFiles = {
    "/favicon.png", "/icon.png", "/favicon.ico", "/favicon.svg", "/robots.txt", "/manifest.json",
};

}  // namespace lancade
