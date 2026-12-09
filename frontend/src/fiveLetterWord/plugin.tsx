import type { GamePlugin, GameComponentProps } from '../plugins/types';
import type { FiveLetterWordState, GameState } from '@lancade/shared';
import { FiveLetterWordGame } from './FiveLetterWordGame';

/**
 * Check if the Five Letter Word plugin can render this server state.
 * @param serverState Current server state.
 * @param gameId Current game id.
 * @returns True when the plugin can render.
 */
function canRender(serverState: GameState, gameId: string): boolean {
  if (gameId !== 'fiveletterword') return false;
  return serverState !== null && typeof serverState === 'object' && 'match' in serverState;
}

/**
 * Get header category text for the UI.
 * @param _serverState Current server state.
 * @returns Header category label.
 */
function getHeaderCategory(_serverState: GameState): string {
  return 'Guess the Word';
}

/**
 * Render the Five Letter Word game component.
 * @param props Shared game component props.
 * @returns React element.
 */
function render(props: GameComponentProps) {
  return (
    <FiveLetterWordGame
      serverState={props.serverState as FiveLetterWordState}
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
    id: "fiveletterword",
    name: "5 Letter Word",
    slogan: "Race to guess the word before anyone else!",
    hideTimer: true,
    joinPanelTitle: 'Join the Game',
    gameSettings: [
      {
        key: 'hardMode',
        label: 'Hard mode',
        type: 'switch',
        help: 'Green letters must stay where they are',
        defaultValue: 0,
      },
      {
        key: 'gracePeriodSeconds',
        label: 'Time to finish after the first solve',
        type: 'duration',
        defaultMinutes: '01',
        defaultSeconds: '00',
      },
    ],
    olympics: true,
  },
  canRender,
  getHeaderCategory,
  render,
};
