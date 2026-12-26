#include "undercoverAgent/plugin.hpp"

#include <memory>
#include <optional>

#include "plugins/demo-video.hpp"
#include "plugins/line-icon.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"
#include "undercoverAgent/undercoveragent.hpp"

namespace lancade {

GameDefinition undercoveragent_definition() {
  return {
      .id = "undercoveragent",
      .name = "Undercover Agent",
      .about = {.short_name = "Undercover Agent",
                .family = std::nullopt,
                .tagline = "Spot who doesn't know the secret word",
                .how_to_play = {"Everyone but the agent sees the secret word",
                                "Take turns giving a clue; the agent bluffs",
                                "Vote out the agent, or fool everyone"},
                .icon = line_icon(R"(<circle cx="12" cy="9" r="4"/>)"
                                  R"(<path d="M4 21c1-4 4-6 8-6s7 2 8 6M6 8h12"/>)"),
                .video_url = demo_video("undercoveragent"),
                .medals = true},
      .min_players = 3,
      .create = [](const GameContext& context) -> std::unique_ptr<Game> {
        return std::make_unique<UndercoverAgentGame>(context);
      },
  };
}

}  // namespace lancade
