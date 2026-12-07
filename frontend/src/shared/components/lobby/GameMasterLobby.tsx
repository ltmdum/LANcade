import { useState } from 'react';
import type { MedalTally, ServerState } from '@lancade/shared';
import type { GamePluginConfig } from '../../../plugins/types';
import { useCatalogue } from '../../hooks/useCatalogue';
import { useRoundTimer } from '../../hooks/useRoundTimer';
import { useWordReuse } from '../../hooks/useWordReuse';
import { ejectPlayer } from '../../utils/api';
import { joinUrl } from '../../utils/accessMode';
import { InviteCard } from './InviteCard';
import { YouRow } from './YouRow';
import { PlayerChips } from './PlayerChips';
import { LobbyMedals } from './LobbyMedals';
import { NextGameCard } from './NextGameCard';
import { StartButton, startBlockedBy } from './StartButton';
import { OptionsSheet } from './OptionsSheet';
import { GameChangeSheet } from './GameChangeSheet';
import { optionsSummary } from './optionsSummary';
import './GameMasterLobby.css';

export interface GameMasterLobbyProps {
  serverState: ServerState;
  config?: GamePluginConfig;
  accessKey: string;
  playerId: string;
  /** The name last used on this device. */
  playerName: string;
  /** Whether the Game Master plays (true) or only watches. */
  isPlaying: boolean;
  onPlayingChange: (playing: boolean) => void;
  onNameSaved: (playerId: string, name: string) => void;
  onUnauthorized: () => void;
  onStarted: () => void;
}

/**
 * The Game Master's lobby: invite people, see who's here, choose the next game and start it.
 * @param props The server's state, the game's config, and who this Game Master is.
 * @returns Lobby element.
 */
export function GameMasterLobby(props: GameMasterLobbyProps) {
  const { serverState, config, accessKey, playerId, isPlaying, onUnauthorized } = props;
  const catalogue = useCatalogue(accessKey);
  const timer = useRoundTimer(serverState.game.id, config?.defaultTimer);
  const [wordReuse, setWordReuse] = useWordReuse(accessKey);
  const [sheet, setSheet] = useState<'options' | 'games' | null>(null);

  const players = serverState.players;
  const you = players.find((player) => player.id === playerId);
  const others = players.filter((player) => player.id !== playerId);
  const colours = serverState.playerColours ?? {};
  const gameSettings = (serverState as { gameSettings?: Record<string, number> }).gameSettings ?? {};
  const tally = (serverState as { olympics?: MedalTally }).olympics ?? {};
  const entry = catalogue.find((game) => game.id === serverState.game.id);
  const gameName = entry?.shortName ?? serverState.game.name;
  const blockedBy = startBlockedBy(gameName, players.length, serverState.minPlayers ?? 1, isPlaying && !you);

  async function eject(id: string) {
    try {
      const { response } = await ejectPlayer(id, accessKey);
      if (response.status === 401) onUnauthorized();
    } catch { /* they stay in the list */ }
  }

  return (
    <div className="lobby">
      {!serverState.firstPlayerGameMaster && (
        <InviteCard url={joinUrl(window.location.origin, serverState.joinPath)} openAtFirst={others.length === 0} />
      )}
      <section className="lobby-section" aria-label="Players">
        <h2 className="lobby-label">Players · {players.length}</h2>
        <YouRow you={you} colour={you ? colours[you.id] : undefined} isPlaying={isPlaying} onPlayingChange={props.onPlayingChange}
          suggestedName={props.playerName} accessKey={accessKey} onNameSaved={props.onNameSaved} />
        {others.length > 0 && <PlayerChips players={others} colours={colours} offlineIds={serverState.offlinePlayerIds ?? []} onEject={eject} />}
      </section>
      <LobbyMedals tally={tally} players={players} colours={colours} />
      {config && (
        <NextGameCard entry={entry} name={serverState.game.name} onChange={() => setSheet('games')} onOptions={() => setSheet('options')}
          summary={optionsSummary(config, serverState.settings, gameSettings, timer)} />
      )}
      <StartButton accessKey={accessKey} blockedBy={blockedBy} onUnauthorized={onUnauthorized} onStarted={props.onStarted}
        durationMs={config?.hideTimer ? 1000 : (timer.minutes * 60 + timer.seconds) * 1000} />
      {sheet === 'options' && config && (
        <OptionsSheet config={config} settings={serverState.settings} gameSettings={gameSettings} timer={timer}
          noRepeatWords={wordReuse} onNoRepeatWordsChange={setWordReuse} accessKey={accessKey} onUnauthorized={onUnauthorized} onClose={() => setSheet(null)} />
      )}
      {sheet === 'games' && (
        <GameChangeSheet games={serverState.games} selectedGameId={serverState.game.id} accessKey={accessKey} onUnauthorized={onUnauthorized} onClose={() => setSheet(null)} />
      )}
    </div>
  );
}
