import { useState } from 'react';
import type { MedalTally, ServerState } from '@lancade/shared';
import type { GamePluginConfig } from '../../../plugins/types';
import { useCatalogue } from '../../hooks/useCatalogue';
import { useRoundTimer, type RoundTimer } from '../../hooks/useRoundTimer';
import { useWordReuse } from '../../hooks/useWordReuse';
import { joinUrl } from '../../utils/accessMode';
import { InviteCard } from './InviteCard';
import { YouRow } from './YouRow';
import { PlayerChips } from './PlayerChips';
import { LobbyMedals } from './LobbyMedals';
import { GameCarousel } from './GameCarousel';
import { StartButton, startBlockedBy } from './StartButton';
import { OptionRows, type OptionHandlers } from './OptionRows';
import { CategoriesScreen } from './CategoriesScreen';
import { buildOptionRows, NO_REPEAT_WORDS, ROUND_TIMER, type OptionRow } from './gameOptions';
import { useLobbyRequests, type LobbyRequests } from './useLobbyRequests';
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
 * What changing each option row does: the round timer stays in the lobby, No repeat words
 * has its own setting, and everything else is one of the game's settings on the server.
 * @param rows The option rows, to find a time setting's multiplier.
 * @param timer The round timer.
 * @param setNoRepeatWords Saves No repeat words.
 * @param requests The lobby's server requests.
 * @param openCategories Opens the categories screen.
 * @returns The handlers.
 */
function optionHandlers(rows: OptionRow[], timer: RoundTimer, setNoRepeatWords: (on: boolean) => void, requests: LobbyRequests, openCategories: () => void): OptionHandlers {
  return {
    onTime: (key, seconds) => {
      if (key === ROUND_TIMER) timer.set(Math.floor(seconds / 60), seconds % 60);
      else {
        const row = rows.find((candidate) => candidate.kind === 'time' && candidate.key === key);
        requests.changeSetting(key, seconds * (row?.kind === 'time' ? row.multiplier : 1));
      }
    },
    onChoice: requests.changeSetting,
    onSwitch: (key, on) => (key === NO_REPEAT_WORDS ? setNoRepeatWords(on) : requests.changeSetting(key, on ? 1 : 0)),
    onCategories: openCategories,
  };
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
  const [noRepeatWords, setNoRepeatWords] = useWordReuse(accessKey);
  const requests = useLobbyRequests(accessKey, onUnauthorized);
  const [view, setView] = useState<'lobby' | 'categories'>('lobby');

  const players = serverState.players;
  const you = players.find((player) => player.id === playerId);
  const others = players.filter((player) => player.id !== playerId);
  const colours = serverState.playerColours ?? {};
  const entry = catalogue.find((game) => game.id === serverState.game.id);
  const gameName = entry?.shortName ?? serverState.game.name;
  const rows = config ? buildOptionRows({
    config, settings: serverState.settings, noRepeatWords, timerSeconds: timer.minutes * 60 + timer.seconds,
    gameSettings: (serverState as { gameSettings?: Record<string, number> }).gameSettings ?? {},
  }) : [];

  if (view === 'categories' && serverState.settings) {
    return <CategoriesScreen settings={serverState.settings} accessKey={accessKey} onUnauthorized={onUnauthorized} onBack={() => setView('lobby')} />;
  }
  return (
    <div className="lobby">
      {!serverState.firstPlayerGameMaster && (
        <InviteCard url={joinUrl(window.location.origin, serverState.joinPath)} openAtFirst={others.length === 0} />
      )}
      <section className="lobby-section" aria-label="Players">
        <h2 className="lobby-label">Players · {players.length}</h2>
        <YouRow you={you} colour={you ? colours[you.id] : undefined} playing={{ isPlaying, onChange: props.onPlayingChange }}
          suggestedName={props.playerName} accessKey={accessKey} onNameSaved={props.onNameSaved} />
        {others.length > 0 && <PlayerChips players={others} colours={colours} offlineIds={serverState.offlinePlayerIds ?? []} onEject={requests.eject} />}
      </section>
      <GameCarousel games={catalogue} selected={{ id: serverState.game.id, shortName: gameName, minPlayers: serverState.minPlayers ?? 1 }}
        playerCount={players.length} onChoose={requests.chooseGame}
        options={<OptionRows title={`${gameName} options`} rows={rows} {...optionHandlers(rows, timer, setNoRepeatWords, requests, () => setView('categories'))} />}
        play={(game) => (
          <StartButton label={`Play ${game.shortName}`} ready={game.id === serverState.game.id} onChoose={() => requests.chooseGame(game.id)}
            accessKey={accessKey} onUnauthorized={onUnauthorized} onStarted={props.onStarted}
            blockedBy={startBlockedBy(game.shortName, players.length, game.minPlayers, isPlaying && !you)}
            durationMs={config?.hideTimer ? 1000 : (timer.minutes * 60 + timer.seconds) * 1000} />
        )} />
      {requests.problem && <p className="lobby-error" role="alert">{requests.problem}</p>}
      <LobbyMedals tally={(serverState as { olympics?: MedalTally }).olympics ?? {}} players={players} colours={colours} />
    </div>
  );
}
