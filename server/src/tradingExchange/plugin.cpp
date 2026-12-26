#include "tradingExchange/plugin.hpp"

#include <memory>
#include <optional>

#include "plugins/demo-video.hpp"
#include "plugins/line-icon.hpp"
#include "plugins/types.hpp"
#include "shared/types.hpp"
#include "tradingExchange/tradingexchange.hpp"

namespace lancade {

GameDefinition tradingexchange_definition() {
  return {
      .id = "tradingexchange",
      .name = "Trading Exchange",
      .about = {.short_name = "Trading Exchange",
                .family = std::nullopt,
                .tagline = "Buy low, sell high on the cards in play",
                .how_to_play = {"Everyone is dealt cards, most of them hidden",
                                "Buy and sell on what all the cards add up to",
                                "Most profit when the cards are revealed wins"},
                .icon = line_icon(R"(<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>)"),
                .video_url = demo_video("tradingexchange"),
                .medals = true},
      .min_players = 2,
      .max_players = std::nullopt,
      .start_countdown = {},
      .create = [](const GameContext& context) -> std::unique_ptr<Game> {
        return std::make_unique<TradingExchangeGame>(context);
      },
  };
}

}  // namespace lancade
