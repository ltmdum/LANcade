import type { GamePlugin, GameFactoryOptions, BaseGame } from '../plugins/types.js';
import { lineIcon } from '../plugins/line-icon.js';
import { demoVideo } from '../plugins/demo-video.js';
import { START_COUNTDOWN_MS } from '../plugins/countdown.js';
import { createGame } from './fiveletterword.js';

function factory(options: GameFactoryOptions): BaseGame {
  const game = createGame({
    clock: options.clock,
    onStateChange: options.onStateChange,
    playerStore: options.playerStore,
    sessionStore: options.sessionStore,
  });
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
      if (state.match.state !== 'finished') return null;
      const nameMap = new Map(state.players.map(p => [p.id, p.name]));
      const solvers = state.match.finishOrder.filter(e => e.solved);
      const nonSolvers = state.match.finishOrder.filter(e => !e.solved);
      if (solvers.length === 0) return null;
      const getName = (e: { playerId: string }) => nameMap.get(e.playerId) || e.playerId;
      const podium: string[][] = [[getName(solvers[0])]];
      if (solvers.length === 1) {
        const silver = nonSolvers.map(getName);
        if (silver.length > 0) podium.push(silver);
      } else if (solvers.length === 2) {
        podium.push([getName(solvers[1])]);
        const bronze = nonSolvers.map(getName);
        if (bronze.length > 0) podium.push(bronze);
      } else {
        for (let i = 1; i < 3; i++) podium.push([getName(solvers[i])]);
      }
      return { podium, playerCount: state.players.length };
    },
  };
}

export const plugin: GamePlugin = {
  definition: {
    id: 'fiveletterword',
    name: '5 Letter Word',
    about: {
      shortName: '5 Letter Word',
      tagline: 'Race to guess the secret word',
      howToPlay: [
        'Everyone guesses the same 5-letter word',
        'Six tries; colours show which letters are right',
        'First to solve it wins',
      ],
      icon: lineIcon('<rect x="2" y="8" width="4" height="8" rx="1"/><rect x="7" y="8" width="4" height="8" rx="1"/><rect x="12" y="8" width="4" height="8" rx="1"/><rect x="17" y="8" width="4" height="8" rx="1"/>'),
      videoUrl: demoVideo('fiveletterword'),
      medals: true,
    },
    startCountdownMs: START_COUNTDOWN_MS,
    factory,
  },
};
