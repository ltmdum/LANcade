#include "telepathy/plugin.hpp"

#include <memory>

#include "plugins/countdown.hpp"
#include "plugins/demo-video.hpp"
#include "plugins/line-icon.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"
#include "telepathy/telepathy.hpp"

namespace lancade {

GameDefinition telepathy_definition() {
  return {
      .id = "telepathy",
      .name = "Telepathy",
      .about = {.short_name = "Telepathy",
                .family = std::nullopt,
                .tagline = "Place the cards in order, without talking",
                .how_to_play = {"Everyone is dealt numbered cards",
                                "Together, play them onto one pile, lowest first",
                                "No communication, vibes only"},
                .icon = line_icon(R"(<rect x="4" y="6" width="10" height="14" rx="2"/>)"
                                  R"(<path d="M10 6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 )"
                                  R"(2h-4"/>)"),
                .video_url = demo_video("telepathy"),
                .medals = false},
      .min_players = 2,
      .max_players = 20,
      .start_countdown = kStartCountdown,
      .create = [](const GameContext& context) -> std::unique_ptr<Game> {
        return std::make_unique<TelepathyGame>(context);
      },
  };
}

}  // namespace lancade
