import type { GamePlugin, GameFactoryOptions, BaseGame } from '../plugins/types.js';
import { lineIcon } from '../plugins/line-icon.js';
import { demoVideo } from '../plugins/demo-video.js';
import { createGame } from './tradingexchange.js';
import { buildPodiumFromScores } from '@lancade/shared';

function factory(options: GameFactoryOptions): BaseGame {
  const game = createGame({
    clock: options.clock,
    onStateChange: options.onStateChange,
    playerStore: options.playerStore,
  });
  return {
    getState: () => game.getState(),
    getLifecycleStage: () => game.getLifecycleStage(),
    joinPlayer: (payload) => game.joinPlayer(payload),
    removePlayer: (playerId) => game.removePlayer(playerId),
    getWaitingOn: () => game.getWaitingOn(),
    submitWord: () => game.submitWord(),
    submitVotes: () => game.submitVotes(),
    startRound: (durationMs) => game.startRound(durationMs),
    endGame: () => game.endGame(),
    handleAction: (playerId, action) => game.handleAction(playerId, action),
    updateSettings: (settings) => game.updateSettings(settings),
    getOlympicsResult: () => {
      const state = game.getState();
      if (state.exchange.state !== 'finished') return null;
      const nameMap = new Map(state.players.map(p => [p.id, p.name]));
      if (!state.exchange.leaderboard) return null;
      const scored: [string, number][] = [];
      for (const entry of state.exchange.leaderboard) {
        scored.push([nameMap.get(entry.playerId) || entry.playerId, entry.pnl]);
      }
      const { podium, playerCount } = buildPodiumFromScores(scored);
      return { podium, playerCount };
    },
  };
}

export const plugin: GamePlugin = {
  definition: {
    id: 'tradingexchange',
    name: 'Trading Exchange',
    about: {
      shortName: 'Trading Exchange',
      tagline: 'Buy low, sell high on the cards in play',
      howToPlay: [
        'Everyone is dealt cards, most of them hidden',
        'Buy and sell on what all the cards add up to',
        'Most profit when the cards are revealed wins',
      ],
      icon: lineIcon('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
      videoUrl: demoVideo('tradingexchange'),
      medals: true,
    },
    minPlayers: 2,
    factory,
  },
};
