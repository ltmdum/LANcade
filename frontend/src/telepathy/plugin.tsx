import type { GamePlugin, GameComponentProps } from '../plugins/types';
import type { TelepathyState, GameState } from '@lancade/shared';
import { TelepathyGame } from './TelepathyGame';

function canRender(serverState: GameState, gameId: string): boolean {
  if (gameId !== 'telepathy') return false;
  return serverState !== null && typeof serverState === 'object' && 'telepathy' in serverState;
}

function getHeaderCategory(serverState: GameState): string {
  if (!serverState || typeof serverState !== 'object') return '';
  const tp = (serverState as TelepathyState).telepathy;
  if (tp.phase === 'playing') {
    return `Round ${tp.round}`;
  }
  if (tp.phase === 'lost') {
    return 'Round Lost';
  }
  if (tp.phase === 'won') {
    return 'Victory!';
  }
  return '';
}

function render(props: GameComponentProps) {
  return (
    <TelepathyGame
      serverState={props.serverState as TelepathyState}
      playerId={props.playerId}
      playerName={props.playerName}
      accessKey={props.accessKey}
      isGameMaster={props.isGameMaster}
      isParticipating={props.isParticipating}
      setShowConfig={props.setShowConfig}
    />
  );
}

export const plugin: GamePlugin = {
  config: {
    id: "telepathy",
    name: "Telepathy",
    slogan: "Can you read the deck?",
    joinPanelTitle: 'Join the Game',
    hideTimer: true,
    gameSettings: [
      {
        key: 'startingRound',
        label: 'Start with',
        type: 'select',
        options: Array.from({ length: 50 }, (_, i) => ({
          label: `${i + 1} card${i === 0 ? '' : 's'}`,
          value: i + 1,
        })),
        defaultValue: 3,
      },
    ],
    olympics: false,
    countdownBetweenRounds: true,
  },
  canRender,
  getHeaderCategory,
  render,
};
