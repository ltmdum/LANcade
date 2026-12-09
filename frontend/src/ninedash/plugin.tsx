import type { GamePlugin, GameComponentProps } from '../plugins/types';
import type { CategoryClashState, GameState } from '@lancade/shared';
import { NineDashGame } from './NineDashGame';

function canRender(serverState: GameState, gameId: string): boolean {
  if (gameId !== 'ninedash') return false;
  return serverState !== null && typeof serverState === 'object' && 'round' in serverState;
}

function getHeaderCategory(): string {
  return '';
}

function render(props: GameComponentProps) {
  return (
    <NineDashGame
      serverState={props.serverState as CategoryClashState}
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
    id: "ninedash",
    name: "Nine Dash",
    slogan: "Nine letters, endless words.",
    defaultTimer: {
      minutes: '02',
      seconds: '00',
    },
    timerLabel: 'Time per round',
    joinPanelTitle: 'Join the Round',
    olympics: true,
  },
  canRender,
  getHeaderCategory,
  render,
};
