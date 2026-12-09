import type { GamePlugin, GameComponentProps } from '../plugins/types';
import type { LastWordStandingState, GameState } from '@lancade/shared';
import { LastWordStandingGame } from './LastWordStandingGame';

/**
 * Check if the Last Word Standing plugin can render this server state.
 * @param serverState Current server state.
 * @param gameId Current game id.
 * @returns True when the plugin can render.
 */
function canRender(serverState: GameState, gameId: string): boolean {
  if (gameId !== 'lastwordstanding') return false;
  return serverState !== null && typeof serverState === 'object' && 'match' in serverState;
}

/**
 * Get header category text for the UI.
 * @param serverState Current server state.
 * @returns Header category label.
 */
function getHeaderCategory(serverState: GameState): string {
  if (!serverState || typeof serverState !== 'object' || !('settings' in serverState)) {
    return 'Category';
  }
  const state = serverState as LastWordStandingState;
  return state.settings?.selectedCategory || 'Category';
}

/**
 * Render the Last Word Standing game component.
 * @param props Shared game component props.
 * @returns React element.
 */
function render(props: GameComponentProps) {
  return (
    <LastWordStandingGame
      serverState={props.serverState as LastWordStandingState}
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
    id: "lastwordstanding",
    name: "Last Word Standing",
    slogan: "Race the clock and survive the votes.",
    defaultTimer: {
      minutes: '00',
      seconds: '20',
    },
    timerLabel: 'Time per turn',
    joinPanelTitle: 'Join the Game',
    sharesWordPool: true,
    olympics: true,
  },
  canRender,
  getHeaderCategory,
  render,
};
