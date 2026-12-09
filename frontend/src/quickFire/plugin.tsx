import type { GamePlugin, GameComponentProps } from '../plugins/types';
import type { CategoryClashState, GameState } from '@lancade/shared';
import { QuickFireGame } from './QuickFireGame';

/**
 * Check if the Quick Fire plugin can render this server state.
 * @param serverState Current server state.
 * @param gameId Current game id.
 * @returns True when the plugin can render.
 */
function canRender(serverState: GameState, gameId: string): boolean {
  if (gameId !== 'quickfire') return false;
  return serverState !== null && typeof serverState === 'object' && 'round' in serverState;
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
  const state = serverState as CategoryClashState;
  return state.settings?.selectedCategory || 'Category';
}

/**
 * Render the Quick Fire game component.
 * @param props Shared game component props.
 * @returns React element.
 */
function render(props: GameComponentProps) {
  return (
    <QuickFireGame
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
    id: "quickfire",
    name: "Category Clash: Quick Fire",
    slogan: "One letter, one category, most words wins.",
    defaultTimer: {
      minutes: '01',
      seconds: '30',
    },
    timerLabel: 'Time per round',
    joinPanelTitle: 'Join the Round',
    sharesWordPool: true,
    olympics: true,
  },
  canRender,
  getHeaderCategory,
  render,
};
