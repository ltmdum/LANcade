import type { GamePlugin, GameComponentProps } from '../plugins/types';
import type { AlphabetRaceState, GameState } from '@lancade/shared';
import { AlphabetRaceGame } from './AlphabetRaceGame';

/**
 * Check if the alphabetrace plugin can render this server state.
 * @param serverState Current server state.
 * @param gameId Current game id.
 * @returns True when the plugin can render.
 */
function canRender(serverState: GameState, gameId: string): boolean {
  if (gameId !== 'alphabetrace') return false;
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
  const state = serverState as AlphabetRaceState;
  return state.settings?.selectedCategory || 'Category';
}

/**
 * Render the Alphabet Race game component.
 * @param props Shared game component props.
 * @returns React element.
 */
function render(props: GameComponentProps) {
  return (
    <AlphabetRaceGame
      serverState={props.serverState as AlphabetRaceState}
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
    id: "alphabetrace",
    name: "Alphabet Race",
    slogan: "A race around the alphabet!",
    defaultTimer: {
      minutes: '00',
      seconds: '10',
    },
    timerLabel: 'Time to vote',
    joinPanelTitle: 'Join the Race',
    sharesWordPool: true,
    olympics: true,
  },
  canRender,
  getHeaderCategory,
  render,
};
