import type { GamePlugin, GameFactoryOptions, BaseGame } from '../plugins/types.js';
import { lineIcon } from '../plugins/line-icon.js';
import { demoVideo } from '../plugins/demo-video.js';
import { createGame } from './telepathy.js';
import { START_COUNTDOWN_MS } from '../plugins/countdown.js';

function factory(options: GameFactoryOptions): BaseGame {
  return createGame({
    clock: options.clock,
    onStateChange: options.onStateChange,
    playerStore: options.playerStore,
  });
}

export const plugin: GamePlugin = {
  definition: {
    id: 'telepathy',
    name: 'Telepathy',
    about: {
      shortName: 'Telepathy',
      tagline: 'Place the cards in order, without talking',
      howToPlay: [
        'Everyone is dealt numbered cards',
        'Together, play them onto one pile, lowest first',
        'No communication, vibes only',
      ],
      icon: lineIcon('<rect x="4" y="6" width="10" height="14" rx="2"/><path d="M10 6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-4"/>'),
      videoUrl: demoVideo('telepathy'),
      medals: false,
    },
    startCountdownMs: START_COUNTDOWN_MS,
    maxPlayers: 20,
    minPlayers: 2,
    factory,
  },
};
