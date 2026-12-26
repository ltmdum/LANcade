#include "alphabetRace/plugin.hpp"

#include <memory>

#include "alphabetRace/alphabetrace.hpp"
#include "plugins/countdown.hpp"
#include "plugins/demo-video.hpp"
#include "plugins/line-icon.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"

namespace lancade {

GameDefinition alphabetrace_definition() {
  return {
      .id = "alphabetrace",
      .name = "Alphabet Race",
      .about = {.short_name = "Alphabet Race",
                .family = std::nullopt,
                .tagline = "First accepted word takes the letter",
                .how_to_play = {"Work through all 26 letters, one at a time",
                                "Be first with a word that fits the category",
                                "Most accepted words wins"},
                .icon = line_icon(R"(<path d="M4 20 8.5 6h1L14 20M5.5 15h7"/>)"
                                  R"(<path d="M16 4v16M16 4h5l-1.5 3L21 10h-5"/>)"),
                .video_url = demo_video("alphabetrace"),
                .medals = true},
      .min_players = 2,
      .start_countdown = kStartCountdown,
      .create = [](const GameContext& context) -> std::unique_ptr<Game> {
        return std::make_unique<AlphabetRaceGame>(context);
      },
  };
}

}  // namespace lancade
