#include "mindMatch/plugin.hpp"

#include <memory>

#include "mindMatch/mindmatch.hpp"
#include "plugins/demo-video.hpp"
#include "plugins/line-icon.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"

namespace lancade {

GameDefinition mindmatch_definition() {
  return {
      .id = "mindmatch",
      .name = "Mind Match",
      .about = {.short_name = "Mind Match",
                .family = std::nullopt,
                .tagline = "Fill in the blank the same as someone else",
                .how_to_play = {"Everyone fills in the same blank",
                                "Match exactly one other player for the most points",
                                "First to the target score wins"},
                .icon =
                    line_icon(R"(<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>)"),
                .video_url = demo_video("mindmatch"),
                .medals = true},
      .min_players = 3,
      .create = [](const GameContext& context) -> std::unique_ptr<Game> {
        return std::make_unique<MindMatchGame>(context);
      },
  };
}

}  // namespace lancade
