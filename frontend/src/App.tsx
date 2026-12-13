import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useServerState, CONNECTION_LOST_MESSAGE } from './shared/hooks/useServerState';
import { ConnectionLostBanner } from './shared/components/ConnectionLostBanner';
import { WaitingBanner } from './shared/components/WaitingBanner';
import { EjectedBanner } from './shared/components/EjectedBanner';
import { EjectionBanner } from './shared/components/EjectionBanner';
import { useWasEjected } from './shared/hooks/useWasEjected';
import { useHeartbeat } from './shared/hooks/useHeartbeat';
import { useReturnToGameMaster } from './shared/hooks/useReturnToGameMaster';
import { useHandoverNotice, markBecameGameMaster } from './shared/hooks/useHandoverNotice';
import { ejectConfirmation } from './shared/utils/ejectConfirmation';
import { useClockSkew } from './shared/hooks/useClockSkew';
import { GameMasterTakeoverBanner } from './shared/components/GameMasterTakeoverBanner';
import { TakeoverRequestDialog } from './shared/components/TakeoverRequestDialog';
import { Notice } from './shared/components/Notice';
import { useSustainedConnectionLoss } from './shared/hooks/useSustainedConnectionLoss';
import { AppHeader, type AppHeaderProps } from './shared/components/AppHeader';
import { JoinScreen, PlayerLobby, type PlayerScreenProps } from './shared/components/lobby/PlayerLobby';
import { PlayerList } from './shared/components/PlayerList';
import { WaitingToJoin } from './shared/components/WaitingToJoin';
import { EndGameButton } from './shared/components/EndGameButton';
import { HowToPlaySheet } from './shared/components/HowToPlaySheet';
import { useCatalogue } from './shared/hooks/useCatalogue';
import { OlympicsMedals } from './shared/components/OlympicsMedals';
import { AppLinks } from './shared/components/AppLinks';
import { StartCountdown } from './shared/components/StartCountdown';
import { useBetweenRoundsCountdown } from './shared/hooks/useBetweenRoundsCountdown';
import type { StartPending } from '@lancade/shared';
import { isInApp, parseAccess } from './shared/utils/accessMode';
import { ejectPlayer, selectGame } from './shared/utils/api';
import { GameMasterLobby } from './shared/components/lobby/GameMasterLobby';
import { PlayerColoursContext } from './shared/hooks/usePlayerColours';
import { BeaconContext } from './shared/hooks/useBeacon';
import { InternetPausedNote } from './shared/components/InternetPausedNote';
import { gamePluginRegistry } from './plugins';
import type { GameState, LifecycleStage, MedalCounts, ServerState } from '@lancade/shared';
import iconImg from './assets/icon.png';
import './App.css';

/** Shared by every render before the first state arrives, so colour readers don't re-render for nothing. */
const NO_COLOURS: Record<string, number> = {};

function App() {
  const access = useMemo(() => parseAccess(window.location.pathname), []);
  const inApp = useMemo(() => isInApp(window.location.search), []);
  const isGameMaster = access.mode === 'gameMaster';
  const accessKey = access.key;

  const [playerName, setPlayerName] = useState(localStorage.getItem('playerName') || '');
  const [playerId, setPlayerId] = useState(localStorage.getItem('playerId') || '');
  const [gameMasterIsPlaying, setGameMasterIsPlaying] = useState(() => {
    if (!isGameMaster) return false;
    const stored = localStorage.getItem('gameMasterIsPlaying');
    return stored === null ? true : stored === 'true';
  });
  const [showConfig, setShowConfig] = useState(isGameMaster);
  const [showGameInfo, setShowGameInfo] = useState(false);
  const clearPlayerIdentity = useCallback(() => {
    localStorage.removeItem('playerId');
    setPlayerId('');
  }, []);

  /**
   * Switch the Game Master between Playing and Watching. Watching takes them out of the
   * player list, so they no longer play.
   * @param next True to play, false to watch.
   */
  const handleGameMasterIsPlaying = useCallback((next: boolean) => {
    if (!next && playerId && accessKey) {
      ejectPlayer(playerId, accessKey).catch(() => { /* local identity is cleared anyway */ });
      clearPlayerIdentity();
    }
    setGameMasterIsPlaying(next);
    localStorage.setItem('gameMasterIsPlaying', String(next));
  }, [playerId, accessKey, clearPlayerIdentity]);

  /**
   * Remember the name the server accepted for this device's player.
   * @param id The player's id.
   * @param name The saved name.
   */
  const handleNameSaved = useCallback((id: string, name: string) => {
    setPlayerId(id);
    setPlayerName(name);
  }, []);

  const handleUnauthorized = useCallback(() => {
    // Server rejected our key (e.g. server restarted with new keys).
    // Wipe local player identity; the URL key is now stale.
    clearPlayerIdentity();
  }, [clearPlayerIdentity]);

  /** The Game Master link was retired by a take-over: carry on as a player. */
  const handleHandedOver = useCallback((playerUrl: string) => {
    window.location.assign(playerUrl);
  }, []);

  /**
   * This player has taken over: keep playing, and open the new Game Master link.
   * @param gameMasterKey The new Game Master key.
   */
  const handleBecameGameMaster = useCallback((gameMasterKey: string) => {
    localStorage.setItem('gameMasterIsPlaying', 'true');
    markBecameGameMaster();
    window.location.assign(`/gm/${gameMasterKey}`);
  }, []);

  const handoverNotice = useHandoverNotice(isGameMaster);

  const { serverState, connection } = useServerState({
    accessKey,
    onHandedOver: handleHandedOver,
    waitingMessage:
      access.mode === 'none'
        ? 'Open this app from your invite link to continue.'
        : 'Connecting...',
    onUnauthorized: handleUnauthorized,
  });

  useReturnToGameMaster(access, serverState !== null, serverState?.firstPlayerGameMaster ?? false);

  // On a beacon, the party Wi-Fi has no internet.
  const beacon = serverState?.beacon ?? false;

  const gameInfo = serverState?.game;
  const gameId = gameInfo?.id || '';
  const gameName = gameInfo?.name || 'Game';
  const catalogue = useCatalogue(accessKey);
  const howToPlay = catalogue.find((game) => game.id === gameId);

  const olympics = (serverState as GameState & { olympics?: Record<string, MedalCounts> })?.olympics;

  const pendingStart =
    (serverState as GameState & { pendingStart?: StartPending | null })?.pendingStart ?? null;

  const pluginConfig = useMemo(() => {
    return gamePluginRegistry.getConfig(gameId);
  }, [gameId]);

  const activePlugin = useMemo(() => {
    if (!serverState || !gameId) return undefined;
    return gamePluginRegistry.findPluginForState(serverState, gameId);
  }, [serverState, gameId]);

  /** This device's player, as the server knows them, or undefined if they haven't joined. */
  const ownPlayer = useMemo(
    () => (playerId ? serverState?.players?.find((player) => player.id === playerId) : undefined),
    [playerId, serverState?.players]
  );
  const isKnownPlayer = ownPlayer !== undefined;

  const waitingPlayers = useMemo(() => serverState?.waitingPlayers ?? [], [serverState?.waitingPlayers]);
  const isWaiting = useMemo(
    () => !!playerId && waitingPlayers.some((player) => player.id === playerId),
    [playerId, waitingPlayers]
  );

  const wasEjected = useWasEjected(playerId, isKnownPlayer || isWaiting, serverState?.sessionId);
  useHeartbeat(accessKey, playerId);
  const clockSkew = useClockSkew(serverState?.serverTime);
  const takeover = serverState?.takeover;
  const offlinePlayerIds = serverState?.offlinePlayerIds;

  const stage: LifecycleStage = serverState?.lifecycleStage ?? 'lobby';
  const gameUnderway = stage === 'playing' || stage === 'between-rounds';

  useEffect(() => {
    if (isGameMaster && showConfig && gameUnderway) {
      setShowConfig(false);
    }
  }, [isGameMaster, gameUnderway, showConfig]);

  /**
   * Show/hide the config panel. Returning to the config once a game is
   * complete wipes that game and opens a fresh instance of the same game,
   * exactly as if the Game Master had re-selected it from the menu.
   * @param show Whether the config panel should be shown.
   */
  const requestShowConfig = useCallback(
    (show: boolean) => {
      if (show && isGameMaster && stage === 'complete' && gameId && accessKey) {
        selectGame(gameId, accessKey)
          .then(({ response }) => {
            if (response.status === 401) {
              handleUnauthorized();
            }
          })
          .finally(() => setShowConfig(true));
        return;
      }
      setShowConfig(show);
    },
    [isGameMaster, stage, gameId, accessKey, handleUnauthorized, setShowConfig]
  );

  const prevStageRef = useRef(stage);
  useEffect(() => {
    if (showGameInfo && prevStageRef.current === 'lobby' && stage !== 'lobby') {
      setShowGameInfo(false);
    }
    // The server ends a game left with too few players, which puts the Game Master back on the menu.
    const wasUnderway = prevStageRef.current === 'playing' || prevStageRef.current === 'between-rounds';
    if (isGameMaster && wasUnderway && stage === 'lobby') {
      setShowConfig(true);
    }
    prevStageRef.current = stage;
  }, [stage, showGameInfo, isGameMaster]);

  const localCountdownKey = useBetweenRoundsCountdown(stage, pluginConfig?.countdownBetweenRounds ?? false);

  const isBetweenGames = !gameId || stage === 'lobby' || stage === 'complete';
  const connectionLost = useSustainedConnectionLoss(connection);

  const isParticipating = isGameMaster ? gameMasterIsPlaying && isKnownPlayer : isKnownPlayer;
  const canSeeGame = isParticipating || isWaiting || isGameMaster;

  /**
   * Players the Game Master may eject while the game is underway: those holding
   * up the round, or between rounds, those whose device has gone quiet.
   */
  const inactivePlayers = useMemo(() => {
    const ids = stage === 'playing'
      ? serverState?.inactivePlayerIds
      : stage === 'between-rounds' ? serverState?.offlinePlayerIds : undefined;
    if (!ids?.length) return [];
    return (serverState?.players ?? []).filter((player) => ids.includes(player.id));
  }, [stage, serverState?.inactivePlayerIds, serverState?.offlinePlayerIds, serverState?.players]);

  const playerCount = serverState?.players?.length || 0;
  const minPlayers = serverState?.minPlayers ?? 1;
  const confirmEject = ejectConfirmation({
    stage,
    playerCount,
    waitingCount: waitingPlayers.length,
    minPlayers,
    ejectingEndsRound: pluginConfig?.ejectingEndsRound ?? false,
  });

  const renderGameView = () => {
    if (!serverState || !canSeeGame || !activePlugin) return null;

    return activePlugin.render({
      serverState,
      playerId,
      playerName,
      accessKey,
      isGameMaster,
      isParticipating,
      setShowConfig: requestShowConfig,
    });
  };

  const showLobby = isGameMaster && showConfig && !!serverState;
  const isJoining = !isGameMaster && !isKnownPlayer && !isWaiting;
  const showPlayerLobby = !isGameMaster && isKnownPlayer && stage === 'lobby';

  const headerCategory = useMemo(() => {
    if (!serverState || !activePlugin) return 'Category';
    return activePlugin.getHeaderCategory(serverState);
  }, [serverState, activePlugin]);

  const header: AppHeaderProps = showLobby ? { kind: 'gameMaster' }
    : isJoining ? { kind: 'join' }
    : showPlayerLobby ? { kind: 'party' }
    : stage !== 'lobby' && canSeeGame && !showConfig ? { kind: 'playing', gameName, category: headerCategory }
    : { kind: 'game', label: isGameMaster ? 'Game Master Console' : 'LANcade', gameName, slogan: pluginConfig?.slogan ?? '', hasGame: !!gameId };
  const plainCard = showLobby || isJoining || showPlayerLobby;

  if (access.mode === 'none') {
    return (
      <div className="app-container">
        <div className="app-content">
          <div className="card">
            <header className="app-header">
              <p className="app-header-label">
                <img src={iconImg} alt="" className="app-header-icon" />
                LANcade
              </p>
              <h1 className="app-header-title">Open your invite link</h1>
              <p className="app-header-description">
                Ask the host to share their player link, then tap it from your phone.
              </p>
            </header>
          </div>
        </div>
      </div>
    );
  }

  // Once a player's connection has stayed lost between games (most likely the
  // host stopping the server), show only the app download links. Mid-game drops
  // keep the game on screen so a brief blip never interrupts play.
  if (!isGameMaster && isBetweenGames && connectionLost) {
    return (
      <div className="app-container">
        <div className="app-content">
          <div className="card">
            <AppLinks heading="Did you enjoy the games?" beacon={beacon} gameOver />
          </div>
        </div>
      </div>
    );
  }

  if (isGameMaster && connection === 'Game Master already connected. Only one Game Master at a time.') {
    return (
      <div className="app-container">
        <div className="app-content">
          <div className="card">
            <header className="app-header">
              <p className="app-header-label">
                <img src={iconImg} alt="" className="app-header-icon" />
                LANcade
              </p>
              <h1 className="app-header-title">Game Master Already Connected</h1>
              <p className="app-header-description">
                Another Game Master is currently connected. Only one Game Master at a time is allowed.
              </p>
            </header>
          </div>
        </div>
      </div>
    );
  }

  const playerScreen: PlayerScreenProps | null = serverState && {
    serverState: serverState as ServerState,
    config: pluginConfig,
    entry: howToPlay,
    accessKey,
    playerId,
    playerName,
    onNameSaved: handleNameSaved,
    onHowToPlay: howToPlay ? () => setShowGameInfo(true) : undefined,
  };

  const page = (
    <div className="app-container">
      {/* A bar across the top of every page while the live connection is down */}
      {serverState && connection === CONNECTION_LOST_MESSAGE && <ConnectionLostBanner />}
      <div className="app-content">
        <div className={plainCard ? 'card app-card-plain' : 'card'}>
          {/* Rules: how to play the game, in the corner once it's going */}
          {howToPlay && !showConfig && stage !== 'lobby' && !isJoining && (
            <button type="button" className="app-rules-button" onClick={() => setShowGameInfo(true)}>
              Rules
            </button>
          )}

          <AppHeader {...header} />

          {/* On a beacon: the phone's internet is paused while it's on the party Wi-Fi */}
          {beacon && <InternetPausedNote />}

          {/* After a take-over: who the Game Master is now */}
          {handoverNotice && <Notice tone="accent" fading>{handoverNotice}</Notice>}

          {/* Everyone hears about a player ejected while the game is underway */}
          {serverState?.ejection && <EjectionBanner notice={serverState.ejection} />}

          {/* The Game Master's lobby: who's here, the next game, Start */}
          {showLobby && (
            <GameMasterLobby
              serverState={serverState as ServerState}
              config={pluginConfig}
              accessKey={accessKey}
              playerId={playerId}
              playerName={playerName}
              isPlaying={gameMasterIsPlaying}
              onPlayingChange={handleGameMasterIsPlaying}
              onNameSaved={handleNameSaved}
              onUnauthorized={handleUnauthorized}
              onStarted={() => setShowConfig(false)}
            />
          )}

          {/* Players may take over as Game Master when the Game Master may be offline */}
          {!isGameMaster && isKnownPlayer && takeover && (
            <GameMasterTakeoverBanner takeover={takeover} playerId={playerId} accessKey={accessKey} onBecameGameMaster={handleBecameGameMaster}
              gameMasterName={serverState?.players?.find((player) => player.id === serverState.gameMasterId)?.name} />
          )}

          {/* Joining: a name, and the game that's next or being played */}
          {isJoining && wasEjected && <EjectedBanner />}
          {isJoining && playerScreen && <JoinScreen {...playerScreen} />}

          {/* A player waiting for the Game Master to start */}
          {showPlayerLobby && playerScreen && <PlayerLobby {...playerScreen} />}

          {/* Waiting players watch the round they joined during */}
          {!isGameMaster && isWaiting && <WaitingBanner />}

          {isGameMaster && takeover?.request && (
            <TakeoverRequestDialog request={takeover.request} clockSkew={clockSkew} accessKey={accessKey} />
          )}

          {/* Game View */}
          {(!showConfig || !isGameMaster) && !showPlayerLobby && renderGameView()}

          {/* Olympics Medal Tally — once a medal game is complete, shown below game view */}
          {olympics && stage === 'complete' && pluginConfig?.olympics && (
            <OlympicsMedals tally={olympics} players={serverState?.players || []} playerName={playerName} colours={serverState?.playerColours} />
          )}

          {/* Players waiting to join, which only the Game Master sees */}
          {isGameMaster && !showConfig && waitingPlayers.length > 0 && (
            <WaitingToJoin
              players={waitingPlayers}
              offlineIds={offlinePlayerIds ?? []}
              accessKey={accessKey}
              onUnauthorized={handleUnauthorized}
            />
          )}

          {/* Players holding the game up, which only the Game Master sees */}
          {isGameMaster && !showConfig && inactivePlayers.length > 0 && (
            <PlayerList
              colours={serverState?.playerColours}
              title="Holding up the game"
              players={inactivePlayers}
              offlineIds={offlinePlayerIds}
              accessKey={accessKey}
              onUnauthorized={handleUnauthorized}
              confirmEject={confirmEject}
            />
          )}

          {/* Game Master End Game Button - shown while a game is underway (Playing or Between rounds) */}
          {isGameMaster && !showConfig && gameUnderway && (
            <EndGameButton
              accessKey={accessKey}
              onUnauthorized={handleUnauthorized}
              onEnded={() => setShowConfig(true)}
            />
          )}

          {/* App Links — shown when connected but no game in progress, or after a game finishes (e.g. with the medal tally); not inside the app itself */}
          {serverState && isBetweenGames && !inApp && (
            <AppLinks beacon={beacon} gameOver={stage === 'complete'} />
          )}

          {/* Connection Status */}
          {!serverState && (
            <div className="app-connection-status">
              {connection}
            </div>
          )}
        </div>
      </div>

      {/* How to play the current game */}
      {showGameInfo && howToPlay && (
        <HowToPlaySheet game={howToPlay} onClose={() => setShowGameInfo(false)} />
      )}

      {/* Pre-round 3-2-1-GO Countdown, for players in the round only */}
      {isParticipating && ((pendingStart && Date.now() < pendingStart.startsAt) || localCountdownKey !== null) && (
        <StartCountdown key={localCountdownKey ?? pendingStart?.startsAt} />
      )}
    </div>
  );
  return (
    <BeaconContext.Provider value={beacon}>
      <PlayerColoursContext.Provider value={serverState?.playerColours ?? NO_COLOURS}>{page}</PlayerColoursContext.Provider>
    </BeaconContext.Provider>
  );
}

export default App;
