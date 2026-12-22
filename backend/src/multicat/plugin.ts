import type { GamePlugin, GameFactoryOptions, BaseGame } from '../plugins/types.js';
import { lineIcon } from '../plugins/line-icon.js';
import { demoVideo } from '../plugins/demo-video.js';
import { START_COUNTDOWN_MS } from '../plugins/countdown.js';
import { createGame } from './multicat.js';

/**
 * Create a Category Clash v2 game instance for the registry.
 * @param options Factory options from the server.
 * @returns Game instance implementing the BaseGame interface.
 */
function factory(options: GameFactoryOptions): BaseGame {
  return createGame({
    clock: options.clock,
    onStateChange: options.onStateChange,
    clientGraceMs: options.clientGraceMs,
    playerStore: options.playerStore,
    sessionStore: options.sessionStore,
  });
}

export const plugin: GamePlugin = {
  definition: {
    id: 'multicat',
    name: 'Category Clash: Multicat',
    about: {
      family: 'Category Clash',
      shortName: 'Multicat',
      tagline: 'One letter, a word for every category',
      howToPlay: [
        'Everyone gets the same letter and categories',
        'Write one word for each category',
        'Vote out the dodgy ones; most words wins',
      ],
      icon: lineIcon('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 4v16"/>'),
      videoUrl: demoVideo('multicat'),
      medals: true,
    },
    startCountdownMs: START_COUNTDOWN_MS,
    factory,
  },
};
