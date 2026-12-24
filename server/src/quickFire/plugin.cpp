#include "quickFire/plugin.hpp"

#include <memory>

#include "plugins/countdown.hpp"
#include "plugins/demo-video.hpp"
#include "plugins/line-icon.hpp"
#include "plugins/types.hpp"
#include "quickFire/quickfire.hpp"
#include "shared/types.hpp"

namespace lancade {

GameDefinition quickfire_definition() {
  return {
      .id = "quickfire",
      .name = "Category Clash: Quick Fire",
      .about = {.short_name = "Quick Fire",
                .family = "Category Clash",
                .tagline = "As many words as you can for one category",
                .how_to_play = {"Everyone gets the same category and letter",
                                "Submit as many words that fit as you can",
                                "Vote out the dodgy ones; most words wins"},
                .icon = line_icon(R"(<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>)"),
                .video_url = demo_video("quickfire"),
                .medals = true},
      .start_countdown = kStartCountdown,
      .create = [](const GameContext& context) -> std::unique_ptr<Game> {
        return std::make_unique<QuickFireGame>(context);
      },
  };
}

}  // namespace lancade
