import type { GamePlugin, GameFactoryOptions, BaseGame } from '../plugins/types.js';
import { lineIcon } from '../plugins/line-icon.js';
import { demoVideo } from '../plugins/demo-video.js';
import { createGame, MindMatchGame } from './mindmatch.js';
import { buildPodiumFromScores } from '@lancade/shared';

function adaptToBaseGame(game: MindMatchGame): BaseGame {
  return {
    getState: () => game.getState(),
    getLifecycleStage: () => game.getLifecycleStage(),
    joinPlayer: (payload) => game.joinPlayer(payload),
    removePlayer: (playerId) => game.removePlayer(playerId),
    getWaitingOn: () => game.getWaitingOn(),
    submitWord: (playerId, word) => game.submitWord(playerId, word),
    submitVotes: (playerId, votes) => game.submitVotes(playerId, votes),
    startRound: (durationMs) => game.startRound(durationMs),
    finishRound: (playerId, roundId) => game.finishRound(playerId, roundId),
    endGame: () => game.endGame(),
    updateSettings: (settings) => game.updateSettings(settings),
    getOlympicsResult: () => {
      const state = game.getState();
      if (state.winnerIds.length === 0) return null;
      const nameMap = new Map(state.players.map(p => [p.id, p.name]));
      const scored = Object.entries(state.scores)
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
    id: 'mindmatch',
    name: 'Mind Match',
    about: {
      shortName: 'Mind Match',
      tagline: 'Fill in the blank the same as someone else',
      howToPlay: [
        'Everyone fills in the same blank',
        'Match exactly one other player for the most points',
        'First to the target score wins',
      ],
      icon: lineIcon('<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>'),
      videoUrl: demoVideo('mindmatch'),
      medals: true,
    },
    minPlayers: 3,
    factory,
  },
};
