import type { GamePlugin, GameFactoryOptions, BaseGame } from '../plugins/types.js';
import { lineIcon } from '../plugins/line-icon.js';
import { demoVideo } from '../plugins/demo-video.js';
import { START_COUNTDOWN_MS } from '../plugins/countdown.js';
import { createGame } from './lastwordstanding.js';
import { buildPodiumFromScores } from '@lancade/shared';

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
    selectCategory: (category: string) => game.selectCategory(category),
    selectRandomCategory: () => game.selectRandomCategory(),
    addCategory: (name: string) => game.addCategory(name),
    getOlympicsResult: () => {
      const state = game.getState();
      if (state.match.state !== 'finished') return null;
      if (state.match.winnerIds.length === 0) return null;
      const nameMap = new Map(state.players.map(p => [p.id, p.name]));
      const scored: [string, number][] = [];
      for (const playerId of state.match.order) {
        scored.push([nameMap.get(playerId) || playerId, state.match.scores[playerId] || 0]);
      }
      const { podium, playerCount } = buildPodiumFromScores(scored);
      return { podium, playerCount };
    },
  };
}

export const plugin: GamePlugin = {
  definition: {
    id: 'lastwordstanding',
    name: 'Last Word Standing',
    about: {
      shortName: 'Last Word Standing',
      tagline: 'Submit a word before the clock runs out',
      howToPlay: [
        'Take turns: you get a category and a letter',
        'Submit a word that fits before time runs out',
        "Run out of time or get voted down twice and you're out",
      ],
      icon: lineIcon('<path d="M2 20 9 6l4 7 3-4 6 11z"/>'),
      videoUrl: demoVideo('lastwordstanding'),
      medals: true,
    },
    startCountdownMs: START_COUNTDOWN_MS,
    minPlayers: 2,
    factory,
  },
};
