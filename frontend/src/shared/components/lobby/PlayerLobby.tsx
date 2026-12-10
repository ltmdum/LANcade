import type { GameCatalogueEntry, MedalTally, ServerState } from '@lancade/shared';
import type { GamePluginConfig } from '../../../plugins/types';
import { pickedCategories, summariseForPlayers } from './gameOptions';
import { UpNextCard } from './UpNextCard';
import { JoinForm } from './JoinForm';
import { YouRow } from './YouRow';
import { PlayerChips } from './PlayerChips';
import { LobbyMedals } from './LobbyMedals';
import { offersTakeover } from '../GameMasterTakeoverBanner';
import './GameMasterLobby.css';
import './PlayerLobby.css';

export interface PlayerScreenProps {
  serverState: ServerState;
  /** The game's config, or undefined when no game is chosen. */
  config?: GamePluginConfig;
  /** The game's catalogue entry, once it has arrived. */
  entry?: GameCatalogueEntry;
  accessKey: string;
  /** This device's player ID, or "" before it has joined. */
  playerId: string;
  /** The name last used on this device. */
  playerName: string;
  onNameSaved: (playerId: string, name: string) => void;
  /** Opens how to play the game; left out until the catalogue arrives. */
  onHowToPlay?: () => void;
}

/**
 * The game card players see, headed by whether the game is next or being played.
 * @param props What the card is headed, the state, the game's config and catalogue entry, and what How to play does.
 * @returns Game card element.
 */
function GameCard({ label, serverState, config, entry, onHowToPlay }: PlayerScreenProps & { label: string }) {
  const gameSettings = (serverState as { gameSettings?: Record<string, number> }).gameSettings ?? {};
  return <UpNextCard label={label} entry={entry} name={serverState.game.name} onHowToPlay={onHowToPlay}
    summary={summariseForPlayers(config, serverState.settings, gameSettings)} categories={pickedCategories(serverState.settings)} />;
}

/**
 * Join the party: a name, and the game that's next or being played.
 * @param props The state, the game, this device's player, and what to do once joined.
 * @returns Join screen element.
 */
export function JoinScreen(props: PlayerScreenProps) {
  const stage = props.serverState.lifecycleStage;
  const underway = stage === 'playing' || stage === 'between-rounds';
  return (
    <div className="lobby">
      <JoinForm accessKey={props.accessKey} playerName={props.playerName} playerId={props.playerId} onNameSaved={props.onNameSaved} />
      <GameCard {...props} label={underway ? 'Being played now' : 'Up next'} />
    </div>
  );
}

/**
 * Waiting for the Game Master to start, with a tip about sound.
 * @returns Status element.
 */
function WaitingStatus() {
  return (
    <div className="player-lobby-status" role="status">
      <span className="player-lobby-pulse" aria-hidden="true" />
      <div>
        <p className="player-lobby-waiting">Waiting for the Game Master to start</p>
        <p className="lobby-sub">The games are better with sound on 🔊</p>
      </div>
    </div>
  );
}

/**
 * A player waiting for the Game Master to start: the next game, who's here, and the medals.
 * The waiting line gives way to the take-over card (shown above) while there's one.
 * @param props The state, the game, this device's player, and how to change their name.
 * @returns Player lobby element.
 */
export function PlayerLobby(props: PlayerScreenProps) {
  const { serverState, playerId } = props;
  const players = serverState.players;
  const you = players.find((player) => player.id === playerId);
  const others = players.filter((player) => player.id !== playerId);
  const colours = serverState.playerColours ?? {};
  return (
    <div className="lobby">
      {!offersTakeover(serverState.takeover) && <WaitingStatus />}
      <GameCard {...props} label={serverState.takeover.noGameMasterYet ? 'First game' : 'Next game'} />
      <section className="lobby-section" aria-label="Players">
        <h2 className="lobby-label">Players · {players.length}</h2>
        <YouRow you={you} colour={you ? colours[you.id] : undefined} suggestedName={props.playerName}
          accessKey={props.accessKey} onNameSaved={props.onNameSaved} />
        {others.length > 0 && (
          <PlayerChips players={others} colours={colours} offlineIds={serverState.offlinePlayerIds ?? []} gameMasterId={serverState.gameMasterId} />
        )}
      </section>
      <LobbyMedals tally={(serverState as { olympics?: MedalTally }).olympics ?? {}} players={players} colours={colours} />
    </div>
  );
}
