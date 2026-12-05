import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useServerState, CONNECTION_LOST_MESSAGE } from './shared/hooks/useServerState';
import { ConnectionLostBanner } from './shared/components/ConnectionLostBanner';
import { WaitingBanner } from './shared/components/WaitingBanner';
import { EjectedBanner } from './shared/components/EjectedBanner';
import { EjectionBanner } from './shared/components/EjectionBanner';
import type { EjectConfirmation } from './shared/components/PlayerList';
import { useWasEjected } from './shared/hooks/useWasEjected';
import { useHeartbeat } from './shared/hooks/useHeartbeat';
import { useHandoverNotice, markBecameAdmin } from './shared/hooks/useHandoverNotice';
import { useClockSkew } from './shared/hooks/useClockSkew';
import { AdminTakeoverBanner } from './shared/components/AdminTakeoverBanner';
import { TakeoverRequestDialog } from './shared/components/TakeoverRequestDialog';
import { Notice } from './shared/components/Notice';
import { useSustainedConnectionLoss } from './shared/hooks/useSustainedConnectionLoss';
import { AdminPanel } from './shared/components/AdminPanel';
import { JoinPanel } from './shared/components/JoinPanel';
import { GameSelector } from './shared/components/GameSelector';
import { CategorySelector } from './shared/components/CategorySelector';
import { RoundControl } from './shared/components/RoundControl';
import { PlayerList } from './shared/components/PlayerList';
import { EndGameButton } from './shared/components/EndGameButton';
import { GameInfoModal } from './shared/components/GameInfoModal';
import { GameSettingsPanel } from './shared/components/GameSettingsPanel';
import { Panel } from './shared/components/Panel';
import { OlympicsMedals } from './shared/components/OlympicsMedals';
import { AppLinks } from './shared/components/AppLinks';
import { StartCountdown } from './shared/components/StartCountdown';
import { useBetweenRoundsCountdown } from './shared/hooks/useBetweenRoundsCountdown';
import type { StartPending } from '@lancade/shared';
import { parseAccess } from './shared/utils/accessMode';
import { getWordReuse, selectGame, setWordReuse } from './shared/utils/api';
import { gamePluginRegistry } from './plugins';
import type { GameState, LifecycleStage, MedalCounts } from '@lancade/shared';
import iconImg from './assets/icon.png';
import './App.css';

function App() {
  const access = useMemo(() => parseAccess(window.location.pathname), []);
  const isAdmin = access.mode === 'admin';
  const accessKey = access.key;

  const [playerName, setPlayerName] = useState(localStorage.getItem('playerName') || '');
  const [playerId, setPlayerId] = useState(localStorage.getItem('playerId') || '');
  const [adminIsPlaying, setAdminIsPlaying] = useState(() => {
    if (!isAdmin) return false;
    const stored = localStorage.getItem('adminIsPlaying');
    return stored === null ? true : stored === 'true';
  });
  const [showConfig, setShowConfig] = useState(isAdmin);
  const [showGameInfo, setShowGameInfo] = useState(false);
  const [reuseEnabled, setReuseEnabled] = useState(true);

  useEffect(() => {
    if (!isAdmin || !accessKey) return;
    (async () => {
      try {
        const { data } = await getWordReuse(accessKey);
        if (typeof data?.enabled === 'boolean') {
          setReuseEnabled(data.enabled);
        }
      } catch {
        // fallback to default
      }
    })();
  }, [isAdmin, accessKey]);

  async function handleReuseToggle(next: boolean) {
    setReuseEnabled(next);
    if (accessKey) {
      try {
        await setWordReuse(next, accessKey);
      } catch {
        // revert silently
      }
    }
  }

  const handleAdminIsPlaying = useCallback((next: boolean) => {
    setAdminIsPlaying(next);
    localStorage.setItem('adminIsPlaying', String(next));
  }, []);

  const clearPlayerIdentity = useCallback(() => {
    localStorage.removeItem('playerId');
    setPlayerId('');
  }, []);

  const handleUnauthorized = useCallback(() => {
    // Server rejected our key (e.g. server restarted with new keys).
    // Wipe local player identity; the URL key is now stale.
    clearPlayerIdentity();
  }, [clearPlayerIdentity]);

  /** The admin link was retired by a take-over: carry on as a player. */
  const handleHandedOver = useCallback((playerUrl: string) => {
    window.location.assign(playerUrl);
  }, []);

  /**
   * This player has taken over: keep playing, and open the new admin link.
   * @param adminKey The new admin key.
   */
  const handleBecameAdmin = useCallback((adminKey: string) => {
    localStorage.setItem('adminIsPlaying', 'true');
    markBecameAdmin();
    window.location.assign(`/admin/${adminKey}`);
  }, []);

  const handoverNotice = useHandoverNotice(isAdmin);

  const { serverState, connection } = useServerState({
    accessKey,
    onHandedOver: handleHandedOver,
    waitingMessage:
      access.mode === 'none'
        ? 'Open this app from your invite link to continue.'
        : 'Connecting...',
    onUnauthorized: handleUnauthorized,
  });

  const gameInfo = serverState?.game;
  const gameId = gameInfo?.id || '';
  const gameName = gameInfo?.name || 'Game';
  const availableGames = serverState?.games || [];
  const settings = serverState?.settings;
  const availableCategories = settings?.categories || [];
  const selectedCategory = settings?.selectedCategory || '';
  const selectedCategories = settings?.selectedCategories || [];
  const categoryMode = settings?.categoryMode || 'single';

  const olympics = (serverState as GameState & { olympics?: Record<string, MedalCounts> })?.olympics;

  const pendingStart =
    (serverState as GameState & { pendingStart?: StartPending | null })?.pendingStart ?? null;

  const pluginConfig = useMemo(() => {
    return gamePluginRegistry.getConfig(gameId);
  }, [gameId]);

  const sharedWordPoolGames = useMemo(() => {
    return gamePluginRegistry
      .getAllConfigs()
      .filter((c) => c.sharesWordPool)
      .map((c) => c.name);
  }, []);

  const isSharedWordPoolGame = gameId
    ? gamePluginRegistry.getConfig(gameId)?.sharesWordPool ?? false
    : false;

  const sharedWordPoolLabel = useMemo(() => {
    if (sharedWordPoolGames.length < 2) return sharedWordPoolGames.join(', ');
    return sharedWordPoolGames.slice(0, -1).join(', ') + ', and ' + sharedWordPoolGames[sharedWordPoolGames.length - 1];
  }, [sharedWordPoolGames]);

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

  const wasEjected = useWasEjected(playerId, isKnownPlayer || isWaiting, !!serverState);
  useHeartbeat(accessKey, playerId);
  const clockSkew = useClockSkew(serverState?.serverTime);
  const takeover = serverState?.takeover;
  const offlinePlayerIds = serverState?.offlinePlayerIds;

  const needsToJoinAsPlayer = isAdmin && adminIsPlaying && !isKnownPlayer;

  const stage: LifecycleStage = serverState?.lifecycleStage ?? 'lobby';
  const gameUnderway = stage === 'playing' || stage === 'between-rounds';

  useEffect(() => {
    if (isAdmin && showConfig && gameUnderway) {
      setShowConfig(false);
    }
  }, [isAdmin, gameUnderway, showConfig]);

  /**
   * Show/hide the config panel. Returning to the config once a game is
   * complete wipes that game and opens a fresh instance of the same game,
   * exactly as if the admin had re-selected it from the menu.
   * @param show Whether the config panel should be shown.
   */
  const requestShowConfig = useCallback(
    (show: boolean) => {
      if (show && isAdmin && stage === 'complete' && gameId && accessKey) {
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
    [isAdmin, stage, gameId, accessKey, handleUnauthorized, setShowConfig]
  );

  const prevStageRef = useRef(stage);
  useEffect(() => {
    if (showGameInfo && prevStageRef.current === 'lobby' && stage !== 'lobby') {
      setShowGameInfo(false);
    }
    prevStageRef.current = stage;
  }, [stage, showGameInfo]);

  const localCountdownKey = useBetweenRoundsCountdown(stage, pluginConfig?.countdownBetweenRounds ?? false);

  const isBetweenGames = !gameId || stage === 'lobby' || stage === 'complete';
  const connectionLost = useSustainedConnectionLoss(connection);

  const isParticipating = isAdmin ? adminIsPlaying && isKnownPlayer : isKnownPlayer;
  const canSeeGame = isParticipating || isWaiting || isAdmin;

  /**
   * Players the admin may eject while the game is underway: those holding
   * up the round, or between rounds, those whose device has gone quiet.
   */
  const inactivePlayers = useMemo(() => {
    const ids = stage === 'playing'
      ? serverState?.inactivePlayerIds
      : stage === 'between-rounds' ? serverState?.offlinePlayerIds : undefined;
    if (!ids?.length) return [];
    return (serverState?.players ?? []).filter((player) => ids.includes(player.id));
  }, [stage, serverState?.inactivePlayerIds, serverState?.offlinePlayerIds, serverState?.players]);

  const ejectingEndsRound = pluginConfig?.ejectingEndsRound ?? false;
  const confirmMidRoundEject = useMemo(
    () => stage === 'playing'
      ? (name: string): EjectConfirmation => ({
        title: `Eject ${name}?`,
        message: ejectingEndsRound ? `Ejecting ${name} will end the round.` : undefined,
      })
      : undefined,
    [stage, ejectingEndsRound]
  );

  const renderGameView = () => {
    if (!serverState || !canSeeGame || !activePlugin) return null;

    return activePlugin.render({
      serverState,
      playerId,
      playerName,
      accessKey,
      isAdmin,
      isParticipating,
      setShowConfig: requestShowConfig,
    });
  };

  const gameSlogan = pluginConfig?.slogan || '';
  const defaultMinutes = pluginConfig?.defaultTimer?.minutes || '01';
  const defaultSeconds = pluginConfig?.defaultTimer?.seconds || '30';
  const roundControlTitle = pluginConfig?.roundControlTitle || 'Round Control';
  const joinPanelTitle = pluginConfig?.joinPanelTitle || 'Join the Round';
  const minPlayers = pluginConfig?.minPlayers;
  const hideTimer = pluginConfig?.hideTimer || false;
  const customDuration = pluginConfig?.customDuration;
  const gameSettingsControls = pluginConfig?.gameSettings;
  const gameSettingsValues = (serverState as GameState & { gameSettings?: Record<string, number> })?.gameSettings;
  const playerCount = serverState?.players?.length || 0;

  const getGameDescription = useCallback((id: string) => {
    return gamePluginRegistry.getConfig(id)?.description;
  }, []);

  const getGameInfo = useCallback((id: string) => {
    const config = gamePluginRegistry.getConfig(id);
    if (!config) return undefined;
    return { name: config.name, description: config.description, instructions: config.instructions };
  }, []);

  const showPlayHeader = stage !== 'lobby' && canSeeGame && !showConfig;

  const headerCategory = useMemo(() => {
    if (!serverState || !activePlugin) return 'Category';
    return activePlugin.getHeaderCategory(serverState);
  }, [serverState, activePlugin]);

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
  if (!isAdmin && isBetweenGames && connectionLost) {
    return (
      <div className="app-container">
        <div className="app-content">
          <div className="card">
            <AppLinks heading="Did you enjoy the games?" />
          </div>
        </div>
      </div>
    );
  }

  if (isAdmin && connection === 'Admin already connected. Only one admin at a time.') {
    return (
      <div className="app-container">
        <div className="app-content">
          <div className="card">
            <header className="app-header">
              <p className="app-header-label">
                <img src={iconImg} alt="" className="app-header-icon" />
                LANcade
              </p>
              <h1 className="app-header-title">Admin Already Connected</h1>
              <p className="app-header-description">
                Another admin is currently connected. Only one admin at a time is allowed.
              </p>
            </header>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <div className="app-content">
        {/* Shared notice for every game while the live connection is down */}
        {serverState && connection === CONNECTION_LOST_MESSAGE && <ConnectionLostBanner />}
        <div className="card">
          {/* Game Info Button */}
          {pluginConfig && !showConfig && (
            <button
              type="button"
              className="app-info-button"
              onClick={() => setShowGameInfo(true)}
              aria-label={`How to play ${gameName}`}
            >
              i
            </button>
          )}

          {/* Header */}
          <header className="app-header">
            {showPlayHeader ? (
              <>
                <p className="app-header-label">{gameName}</p>
                <h1 className="app-header-title-small">{headerCategory}</h1>
              </>
            ) : (
              <>
                <p className="app-header-label">
                  <img src={iconImg} alt="" className="app-header-icon" />
                  {isAdmin ? 'Admin Console' : 'LANcade'}
                </p>
                <h1 className="app-header-title">{gameName}</h1>
                {gameSlogan && (
                  <p className="app-header-description">{gameSlogan}</p>
                )}
                {!gameId && (
                  <p className="app-header-description">Pick a game and start playing.</p>
                )}
              </>
            )}
          </header>

          {/* After a take-over: who the admin is now */}
          {handoverNotice && <Notice tone="accent">{handoverNotice}</Notice>}

          {/* Config View for Admin */}
          {isAdmin && showConfig && (
            <>
              <AdminPanel
                accessKey={accessKey}
                isPlaying={adminIsPlaying}
                setIsPlaying={handleAdminIsPlaying}
                playerId={playerId}
                playingAs={ownPlayer?.name}
                clearPlayerIdentity={clearPlayerIdentity}
              />
              {adminIsPlaying && (
                <JoinPanel
                  accessKey={accessKey}
                  playerName={playerName}
                  setPlayerName={setPlayerName}
                  playerId={playerId}
                  setPlayerId={setPlayerId}
                  title={isKnownPlayer ? 'Change Name' : 'Join as Player'}
                  submitLabel={isKnownPlayer ? 'Save' : 'Join Game'}
                />
              )}
              <GameSelector
                games={availableGames}
                selectedGameId={gameId}
                accessKey={accessKey}
                onUnauthorized={handleUnauthorized}
                getGameDescription={getGameDescription}
                getGameInfo={getGameInfo}
              />
              {availableCategories.length > 0 && (
                <CategorySelector
                  categories={availableCategories}
                  selectedCategory={selectedCategory}
                  selectedCategories={selectedCategories}
                  categoryMode={categoryMode}
                  accessKey={accessKey}
                  onUnauthorized={handleUnauthorized}
                />
              )}
              {isSharedWordPoolGame && (
                <Panel title="Cross-Game Word Reuse">
                  <label className="admin-panel-toggle-row">
                    <span className="admin-panel-toggle-label">Prevent reusing words</span>
                    <span className="admin-panel-toggle">
                      <input
                        type="checkbox"
                        checked={reuseEnabled}
                        onChange={(e) => handleReuseToggle(e.target.checked)}
                      />
                      <span className="admin-panel-toggle-track">
                        <span className="admin-panel-toggle-thumb" />
                      </span>
                    </span>
                  </label>
                  <p className="admin-panel-status">
                    {`Words submitted in previous games of ${sharedWordPoolLabel} will be ${reuseEnabled ? 'blocked' : 'allowed'}.`}
                  </p>
                </Panel>
              )}
              {gameSettingsControls && (
                <GameSettingsPanel
                  controls={gameSettingsControls}
                  values={gameSettingsValues || {}}
                  accessKey={accessKey}
                  onUnauthorized={handleUnauthorized}
                />
              )}
              <RoundControl
                accessKey={accessKey}
                onUnauthorized={handleUnauthorized}
                onRoundStarted={() => setShowConfig(false)}
                title={roundControlTitle}
                defaultMinutes={defaultMinutes}
                defaultSeconds={defaultSeconds}
                playerCount={playerCount}
                minPlayers={minPlayers}
                hideTimer={hideTimer}
                customDuration={customDuration}
                needsToJoinAsPlayer={needsToJoinAsPlayer}
              />
              <PlayerList
                players={serverState?.players || []}
                offlineIds={offlinePlayerIds}
                accessKey={accessKey}
                onUnauthorized={handleUnauthorized}
              />
            </>
          )}

          {/* Join View for Players (player-only URL — admin uses the panel above) */}
          {!isAdmin && !isKnownPlayer && !isWaiting && wasEjected && <EjectedBanner />}
          {!isAdmin && !isKnownPlayer && !isWaiting && (
            <JoinPanel
              accessKey={accessKey}
              playerName={playerName}
              setPlayerName={setPlayerName}
              playerId={playerId}
              setPlayerId={setPlayerId}
              title={joinPanelTitle}
            />
          )}

          {/* Waiting players watch the round they joined during */}
          {!isAdmin && isWaiting && <WaitingBanner />}

          {/* Everyone hears about a player ejected while the game is underway */}
          {serverState?.ejection && <EjectionBanner notice={serverState.ejection} />}

          {/* Players may take over as admin when the admin may be offline */}
          {!isAdmin && isKnownPlayer && takeover && (
            <AdminTakeoverBanner takeover={takeover} playerId={playerId} accessKey={accessKey} onBecameAdmin={handleBecameAdmin} />
          )}
          {isAdmin && takeover?.request && (
            <TakeoverRequestDialog request={takeover.request} clockSkew={clockSkew} accessKey={accessKey} />
          )}

          {/* Olympics Medal Tally — in the lobby, shown above game view and below any banners */}
          {olympics && stage === 'lobby' && (
            <OlympicsMedals tally={olympics} players={serverState?.players || []} playerName={playerName} />
          )}

          {/* Game View */}
          {(!showConfig || !isAdmin) && renderGameView()}

          {/* Olympics Medal Tally — once a medal game is complete, shown below game view */}
          {olympics && stage === 'complete' && pluginConfig?.olympics && (
            <OlympicsMedals tally={olympics} players={serverState?.players || []} playerName={playerName} />
          )}

          {/* Players waiting to join, which only the admin sees */}
          {isAdmin && !showConfig && waitingPlayers.length > 0 && (
            <PlayerList
              title="Waiting to Join"
              players={waitingPlayers}
              offlineIds={offlinePlayerIds}
              accessKey={accessKey}
              onUnauthorized={handleUnauthorized}
            />
          )}

          {/* Players holding the game up, which only the admin sees */}
          {isAdmin && !showConfig && inactivePlayers.length > 0 && (
            <PlayerList
              title="Inactive"
              players={inactivePlayers}
              offlineIds={offlinePlayerIds}
              accessKey={accessKey}
              onUnauthorized={handleUnauthorized}
              confirmEject={confirmMidRoundEject}
            />
          )}

          {/* Admin End Game Button - shown while a game is underway (Playing or Between rounds) */}
          {isAdmin && !showConfig && gameUnderway && (
            <EndGameButton
              accessKey={accessKey}
              onUnauthorized={handleUnauthorized}
              onEnded={() => setShowConfig(true)}
            />
          )}

          {/* How to Play link — shown in the lobby for players */}
          {pluginConfig && stage === 'lobby' && !isAdmin && isKnownPlayer && (
            <button
              type="button"
              className="app-how-to-play"
              onClick={() => setShowGameInfo(true)}
            >
              How to Play
            </button>
          )}

          {/* App Links — shown when connected but no game in progress, or after a game finishes (e.g. with the medal tally) */}
          {serverState && isBetweenGames && (
            <AppLinks />
          )}

          {/* Connection Status */}
          {!serverState && (
            <div className="app-connection-status">
              {connection}
            </div>
          )}
        </div>
      </div>

      {/* Game Info Modal */}
      {showGameInfo && pluginConfig && (
        <GameInfoModal
          name={pluginConfig.name}
          description={pluginConfig.description}
          instructions={pluginConfig.instructions}
          gameId={gameId}
          onClose={() => setShowGameInfo(false)}
        />
      )}

      {/* Pre-round 3-2-1-GO Countdown, for players in the round only */}
      {isParticipating && ((pendingStart && Date.now() < pendingStart.startsAt) || localCountdownKey !== null) && (
        <StartCountdown key={localCountdownKey ?? pendingStart?.startsAt} />
      )}
    </div>
  );
}

export default App;
