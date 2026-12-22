import type { GamePlugin, GameFactoryOptions, BaseGame } from '../plugins/types.js';
import { lineIcon } from '../plugins/line-icon.js';
import { demoVideo } from '../plugins/demo-video.js';
import { START_COUNTDOWN_MS } from '../plugins/countdown.js';
import { createGame } from './ninedash.js';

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
    id: 'ninedash',
    name: 'Nine Dash',
    about: {
      shortName: 'Nine Dash',
      tagline: 'Make words from a grid of nine letters',
      howToPlay: [
        'Nine letters in a 3×3 grid',
        'Build as many words as you can; longer scores more',
        'Find the nine-letter word for double points',
      ],
      icon: lineIcon('<rect x="3" y="3" width="5" height="5" rx="1"/><rect x="9.5" y="3" width="5" height="5" rx="1"/><rect x="16" y="3" width="5" height="5" rx="1"/><rect x="3" y="9.5" width="5" height="5" rx="1"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><rect x="16" y="9.5" width="5" height="5" rx="1"/><rect x="3" y="16" width="5" height="5" rx="1"/><rect x="9.5" y="16" width="5" height="5" rx="1"/><rect x="16" y="16" width="5" height="5" rx="1"/>'),
      videoUrl: demoVideo('ninedash'),
      medals: true,
    },
    startCountdownMs: START_COUNTDOWN_MS,
    factory,
  },
};
