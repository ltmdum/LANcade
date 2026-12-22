import type { GamePlugin, GameFactoryOptions, BaseGame } from '../plugins/types.js';
import { lineIcon } from '../plugins/line-icon.js';
import { demoVideo } from '../plugins/demo-video.js';
import { createGame } from './alphabetrace.js';
import { buildPodiumFromScores } from '@lancade/shared';
import { START_COUNTDOWN_MS } from '../plugins/countdown.js';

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
    handleAction: (playerId, action) => game.handleAction(playerId, action),
    selectCategory: (category: string) => game.selectCategory(category),
    selectRandomCategory: () => game.selectRandomCategory(),
    addCategory: (name: string) => game.addCategory(name),
    getOlympicsResult: () => {
      const state = game.getState();
      if (state.match.state !== 'finished') return null;
      const nameMap = new Map(state.players.map(p => [p.id, p.name]));
      const scored = Object.entries(state.match.scores)
        .map(([id, score]) => [nameMap.get(id) || id, score] as [string, number]);
      const { podium, playerCount } = buildPodiumFromScores(scored);
      return { podium, playerCount };
    },
  };
}

export const plugin: GamePlugin = {
  definition: {
    id: 'alphabetrace',
    name: 'Alphabet Race',
    about: {
      shortName: 'Alphabet Race',
      tagline: 'First accepted word takes the letter',
      howToPlay: [
        'Work through all 26 letters, one at a time',
        'Be first with a word that fits the category',
        'Most accepted words wins',
      ],
      icon: lineIcon('<path d="M4 20 8.5 6h1L14 20M5.5 15h7"/><path d="M16 4v16M16 4h5l-1.5 3L21 10h-5"/>'),
      videoUrl: demoVideo('alphabetrace'),
      medals: true,
    },
    startCountdownMs: START_COUNTDOWN_MS,
    minPlayers: 2,
    factory,
  },
};
