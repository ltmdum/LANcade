#include "plugins/demo-video.hpp"

#include <optional>
#include <string>
#include <string_view>

#include "shared/constants.hpp"

namespace lancade {
namespace {

/// Where the docs folder, and so each game's demo video, is published.
constexpr std::string_view kVideos = "https://ltmdum.github.io/LANcade/videos";

/**
 * @brief The file a demo video's address names in the published folder, such as `quickfire.mp4`.
 * @param url An address.
 * @return The file, or nullopt for an address outside the folder.
 */
std::optional<std::string_view> published_file(std::string_view url) {
  if (!url.starts_with(kVideos) || !url.substr(kVideos.size()).starts_with('/')) {
    return std::nullopt;
  }
  return url.substr(kVideos.size() + 1);
}

}  // namespace

std::string demo_video(std::string_view name) {
  return std::string(kVideos) + "/" + std::string(name) + ".mp4";
}

std::optional<std::string> demo_poster(std::string_view url) {
  if (!published_file(url)) {
    return std::nullopt;
  }
  constexpr std::string_view kVideo = ".mp4";
  std::string poster(url);
  if (poster.ends_with(kVideo)) {
    poster.replace(poster.size() - kVideo.size(), kVideo.size(), ".jpg");
  }
  return poster;
}

std::string local_demo_video(std::string_view url) {
  const auto file = published_file(url);
  return file ? std::string(kLocalDocsPath) + "/videos/" + std::string(*file) : std::string(url);
}

}  // namespace lancade
