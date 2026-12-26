#include "fiveLetterWord/plugin.hpp"

#include <memory>

#include "fiveLetterWord/fiveletterword.hpp"
#include "plugins/countdown.hpp"
#include "plugins/demo-video.hpp"
#include "plugins/line-icon.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"

namespace lancade {

GameDefinition fiveletterword_definition() {
  return {
      .id = "fiveletterword",
      .name = "5 Letter Word",
      .about = {.short_name = "5 Letter Word",
                .family = std::nullopt,
                .tagline = "Race to guess the secret word",
                .how_to_play = {"Everyone guesses the same 5-letter word",
                                "Six tries; colours show which letters are right",
                                "First to solve it wins"},
                .icon = line_icon(R"(<rect x="2" y="8" width="4" height="8" rx="1"/>)"
                                  R"(<rect x="7" y="8" width="4" height="8" rx="1"/>)"
                                  R"(<rect x="12" y="8" width="4" height="8" rx="1"/>)"
                                  R"(<rect x="17" y="8" width="4" height="8" rx="1"/>)"),
                .video_url = demo_video("fiveletterword"),
                .medals = true},
      .start_countdown = kStartCountdown,
      .create = [](const GameContext& context) -> std::unique_ptr<Game> {
        return std::make_unique<FiveLetterWordGame>(context);
      },
  };
}

}  // namespace lancade
