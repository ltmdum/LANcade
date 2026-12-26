#include "multicat/plugin.hpp"

#include <memory>

#include "multicat/multicat.hpp"
#include "plugins/countdown.hpp"
#include "plugins/demo-video.hpp"
#include "plugins/line-icon.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"

namespace lancade {

GameDefinition multicat_definition() {
  return {
      .id = "multicat",
      .name = "Category Clash: Multicat",
      .about =
          {.short_name = "Multicat",
           .family = "Category Clash",
           .tagline = "One letter, a word for every category",
           .how_to_play = {"Everyone gets the same letter and categories",
                           "Write one word for each category",
                           "Vote out the dodgy ones; most words wins"},
           .icon = line_icon(
               R"(<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 4v16"/>)"),
           .video_url = demo_video("multicat"),
           .medals = true},
      .start_countdown = kStartCountdown,
      .create = [](const GameContext& context) -> std::unique_ptr<Game> {
        return std::make_unique<MulticatGame>(context);
      },
  };
}

}  // namespace lancade
