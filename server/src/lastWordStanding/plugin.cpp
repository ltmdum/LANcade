#include "lastWordStanding/plugin.hpp"

#include <memory>

#include "lastWordStanding/lastwordstanding.hpp"
#include "plugins/countdown.hpp"
#include "plugins/demo-video.hpp"
#include "plugins/line-icon.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"

namespace lancade {

GameDefinition lastwordstanding_definition() {
  return {
      .id = "lastwordstanding",
      .name = "Last Word Standing",
      .about = {.short_name = "Last Word Standing",
                .family = std::nullopt,
                .tagline = "Submit a word before the clock runs out",
                .how_to_play = {"Take turns: you get a category and a letter",
                                "Submit a word that fits before time runs out",
                                "Run out of time or get voted down twice and you're out"},
                .icon = line_icon(R"(<path d="M2 20 9 6l4 7 3-4 6 11z"/>)"),
                .video_url = demo_video("lastwordstanding"),
                .medals = true},
      .min_players = 2,
      .start_countdown = kStartCountdown,
      .create = [](const GameContext& context) -> std::unique_ptr<Game> {
        return std::make_unique<LastWordStandingGame>(context);
      },
  };
}

}  // namespace lancade
