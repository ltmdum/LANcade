#include "ninedash/plugin.hpp"

#include <memory>
#include <optional>

#include "ninedash/ninedash.hpp"
#include "plugins/countdown.hpp"
#include "plugins/demo-video.hpp"
#include "plugins/line-icon.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"

namespace lancade {

GameDefinition ninedash_definition() {
  return {
      .id = "ninedash",
      .name = "Nine Dash",
      .about =
          {.short_name = "Nine Dash",
           .family = std::nullopt,
           .tagline = "Make words from a grid of nine letters",
           .how_to_play = {"Nine letters in a 3×3 grid",
                           "Build as many words as you can; longer scores more",
                           "Find the nine-letter word for double points"},
           .icon = line_icon(
               R"(<rect x="3" y="3" width="5" height="5" rx="1"/><rect x="9.5" y="3" width="5" height="5" rx="1"/><rect x="16" y="3" width="5" height="5" rx="1"/><rect x="3" y="9.5" width="5" height="5" rx="1"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><rect x="16" y="9.5" width="5" height="5" rx="1"/><rect x="3" y="16" width="5" height="5" rx="1"/><rect x="9.5" y="16" width="5" height="5" rx="1"/><rect x="16" y="16" width="5" height="5" rx="1"/>)"),
           .video_url = demo_video("ninedash"),
           .medals = true},
      .start_countdown = kStartCountdown,
      .create = [](const GameContext& context) -> std::unique_ptr<Game> {
        return std::make_unique<NineDashGame>(context);
      },
  };
}

}  // namespace lancade
