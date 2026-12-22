import type { GamePlugin, GameFactoryOptions, BaseGame } from '../plugins/types.js';
import { lineIcon } from '../plugins/line-icon.js';
import { demoVideo } from '../plugins/demo-video.js';
import { START_COUNTDOWN_MS } from '../plugins/countdown.js';
import { createGame } from './quickfire.js';

/**
 * Create a Category Clash v1 game instance for the registry.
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
    id: 'quickfire',
    name: 'Category Clash: Quick Fire',
    about: {
      family: 'Category Clash',
      shortName: 'Quick Fire',
      tagline: 'As many words as you can for one category',
      howToPlay: [
        'Everyone gets the same category and letter',
        'Submit as many words that fit as you can',
        'Vote out the dodgy ones; most words wins',
      ],
      icon: lineIcon('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
      videoUrl: demoVideo('quickfire'),
      medals: true,
    },
    startCountdownMs: START_COUNTDOWN_MS,
    factory,
  },
};
