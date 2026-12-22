import type { GamePlugin, GameFactoryOptions, BaseGame } from '../plugins/types.js';
import { lineIcon } from '../plugins/line-icon.js';
import { demoVideo } from '../plugins/demo-video.js';
import { createGame, DoubleBluffGame } from './doublebluff.js';
import { buildPodiumFromScores } from '@lancade/shared';

function adaptToBaseGame(game: DoubleBluffGame): BaseGame {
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
    id: 'doublebluff',
    name: 'Undercover Agent: Double Bluff',
    about: {
      family: 'Undercover Agent',
      shortName: 'Double Bluff',
      tagline: 'Two clues each, but only one is shown',
      howToPlay: [
        'Everyone but the agent sees the secret word',
        'Give two clues at once; one from each pair is shown',
        'Vote out the agent, or fool everyone',
      ],
      icon: lineIcon('<circle cx="7" cy="9" r="3"/><circle cx="17" cy="9" r="3"/><path d="M1 20c.6-3 3-5 6-5s5.4 2 6 5M13 17c1-1.3 2.4-2 4-2 3 0 5.4 2 6 5M3 8h8M13 8h8"/>'),
      videoUrl: demoVideo('doublebluff'),
      medals: true,
    },
    minPlayers: 3,
    factory,
  },
};
