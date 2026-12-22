import type { GamePlugin, GameFactoryOptions, BaseGame } from '../plugins/types.js';
import { lineIcon } from '../plugins/line-icon.js';
import { demoVideo } from '../plugins/demo-video.js';
import { createGame, UndercoverAgentGame } from './undercoveragent.js';
import { buildPodiumFromScores } from '@lancade/shared';

function adaptToBaseGame(game: UndercoverAgentGame): BaseGame {
  return {
    getState: () => game.getState(),
    getLifecycleStage: () => game.getLifecycleStage(),
    joinPlayer: (payload) => game.joinPlayer(payload),
    removePlayer: (playerId) => game.removePlayer(playerId),
    getWaitingOn: () => game.getWaitingOn(),
    submitWord: (playerId, word) => game.submitWord(playerId, word),
    submitVotes: (playerId, votes) => game.submitVotes(playerId, votes),
    startRound: (durationMs) => game.startRound(durationMs),
    endGame: () => game.endGame(),
    updateSettings: (settings) => game.updateSettings(settings),
    getOlympicsResult: () => {
      const state = game.getState();
      if (state.match.winnerIds.length === 0 && state.match.state !== 'finished') return null;
      const nameMap = new Map(state.players.map(p => [p.id, p.name]));
      const scored = Object.entries(state.match.scores)
        .map(([id, score]) => [nameMap.get(id) || id, score] as [string, number]);
      const { podium, playerCount } = buildPodiumFromScores(scored);
      return { podium, playerCount };
    },
  };
}

function factory(options: GameFactoryOptions): BaseGame {
  const game = createGame({
    clock: options.clock,
    onStateChange: options.onStateChange,
    playerStore: options.playerStore,
    sessionStore: options.sessionStore,
  });
  return adaptToBaseGame(game);
}

export const plugin: GamePlugin = {
  definition: {
    id: 'undercoveragent',
    name: 'Undercover Agent',
    about: {
      shortName: 'Undercover Agent',
      tagline: "Spot who doesn't know the secret word",
      howToPlay: [
        'Everyone but the agent sees the secret word',
        'Take turns giving a clue; the agent bluffs',
        'Vote out the agent, or fool everyone',
      ],
      icon: lineIcon('<circle cx="12" cy="9" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6M6 8h12"/>'),
      videoUrl: demoVideo('undercoveragent'),
      medals: true,
    },
    minPlayers: 3,
    factory,
  },
};
