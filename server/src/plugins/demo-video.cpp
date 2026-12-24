#include "plugins/demo-video.hpp"

#include <string>
#include <string_view>

namespace lancade {
namespace {

/// Where the docs folder, and so each game's demo video, is published.
constexpr std::string_view kVideos = "https://ltmdum.github.io/LANcade/videos";

}  // namespace

std::string demo_video(std::string_view name) {
  return std::string(kVideos) + "/" + std::string(name) + ".mp4";
}

}  // namespace lancade
