import type { GamePlugin, GameComponentProps } from '../plugins/types';
import type { MindMatchState, GameState } from '@lancade/shared';
import { MindMatchGame } from './MindMatchGame';

/**
 * Check if the Mind Match plugin can render this server state.
 * @param serverState Current server state.
 * @param gameId Current game id.
 * @returns True when the plugin can render.
 */
function canRender(serverState: GameState, gameId: string): boolean {
  if (gameId !== 'mindmatch') return false;
  return serverState !== null && typeof serverState === 'object' && 'round' in serverState && 'scores' in serverState;
}

/**
 * Get header category text for the UI.
 * @param serverState Current server state.
 * @returns Header category label.
 */
function getHeaderCategory(serverState: GameState): string {
  if (!serverState || typeof serverState !== 'object' || !('round' in serverState)) {
    return 'Mind Match';
  }
  const state = serverState as MindMatchState;
  if (state.round?.prompt) {
    const prompt = state.round.prompt;
    return prompt.blankPosition === 'before'
      ? `_____ ${prompt.text}`
      : `${prompt.text} _____`;
  }
  return 'Mind Match';
}

/**
 * Render the Mind Match game component.
 * @param props Shared game component props.
 * @returns React element.
 */
function render(props: GameComponentProps) {
  return (
    <MindMatchGame
      serverState={props.serverState as MindMatchState}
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
    id: "mindmatch",
    name: "Mind Match",
    slogan: "Match minds with your fellow players.",
    defaultTimer: {
      minutes: '00',
      seconds: '30',
    },
    joinPanelTitle: 'Join the Game',
    hideTimer: true,
    gameSettings: [
      {
        key: 'winningScore',
        label: 'Points to win',
        type: 'select',
        options: Array.from({ length: 20 }, (_, i) => ({
          label: `${(i + 1) * 5} points`,
          value: (i + 1) * 5,
        })),
        defaultValue: 25,
      },
    ],
    olympics: true,
  },
  canRender,
  getHeaderCategory,
  render,
};
