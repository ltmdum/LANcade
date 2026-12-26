#include "doubleBluff/plugin.hpp"

#include <memory>

#include "doubleBluff/doublebluff.hpp"
#include "plugins/demo-video.hpp"
#include "plugins/line-icon.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"

namespace lancade {

GameDefinition doublebluff_definition() {
  return {
      .id = "doublebluff",
      .name = "Undercover Agent: Double Bluff",
      .about = {.short_name = "Double Bluff",
                .family = "Undercover Agent",
                .tagline = "Two clues each, but only one is shown",
                .how_to_play = {"Everyone but the agent sees the secret word",
                                "Give two clues at once; one from each pair is shown",
                                "Vote out the agent, or fool everyone"},
                .icon = line_icon(R"(<circle cx="7" cy="9" r="3"/><circle cx="17" cy="9" r="3"/>)"
                                  R"(<path d="M1 20c.6-3 3-5 6-5s5.4 2 6 5M13 17c1-1.3 2.4-2 4-2 )"
                                  R"(3 0 5.4 2 6 5M3 8h8M13 8h8"/>)"),
                .video_url = demo_video("doublebluff"),
                .medals = true},
      .min_players = 3,
      .create = [](const GameContext& context) -> std::unique_ptr<Game> {
        return std::make_unique<DoubleBluffGame>(context);
      },
  };
}

}  // namespace lancade
