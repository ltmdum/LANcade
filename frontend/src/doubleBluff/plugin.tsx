import type { GamePlugin, GameComponentProps } from '../plugins/types';
import type { DoubleBluffState, GameState } from '@lancade/shared';
import { DoubleBluffGame } from './DoubleBluffGame';

function canRender(serverState: GameState, gameId: string): boolean {
  if (gameId !== 'doublebluff') return false;
  return serverState !== null && typeof serverState === 'object' && 'match' in serverState;
}

function getHeaderCategory(_serverState: GameState): string {
  return 'Undercover Agent: Double Bluff';
}

function render(props: GameComponentProps) {
  return (
    <DoubleBluffGame
      serverState={props.serverState as DoubleBluffState}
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
    id: "doublebluff",
    name: "Undercover Agent: Double Bluff",
    slogan: "Find the imposter among you! Two simultaneous clues each.",
    joinPanelTitle: 'Join the Game',
    hideTimer: true,
    gameSettings: [
      {
        key: 'winningScore',
        label: 'Points to win',
        type: 'select',
        options: [
          { label: '5', value: 5 },
          { label: '10', value: 10 },
          { label: '15', value: 15 },
          { label: '20', value: 20 },
          { label: '25', value: 25 },
          { label: '30', value: 30 },
        ],
        defaultValue: 10,
      },
    ],
    olympics: true,
    ejectingEndsRound: true,
  },
  canRender,
  getHeaderCategory,
  render,
};
