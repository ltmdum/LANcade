import type { TradingExchangeLeaderboardEntry } from '@lancade/shared';
import { buildPodiumFromScores, medalEmojiForPodium } from '@lancade/shared';
import { PlayerAvatar } from '../../shared/components/PlayerAvatar';
import { usePlayerTextClass } from '../../shared/hooks/usePlayerColours';

interface LeaderboardProps {
  leaderboard: TradingExchangeLeaderboardEntry[];
  winnerIds: string[];
  trueValue: number | null;
}

/**
 * Final game leaderboard showing full player names and P&L.
 * @param props Leaderboard props.
 * @returns Leaderboard element.
 */
export function Leaderboard({ leaderboard, winnerIds, trueValue }: LeaderboardProps) {
  const { podium, playerCount } = buildPodiumFromScores(leaderboard.map(e => [e.playerName, e.pnl]));

  return (
    <div className="te-leaderboard">
      <h3 className="te-leaderboard__title">Final Results</h3>
      {trueValue !== null && (
        <p className="te-leaderboard__true-value">
          True Value: <strong>{trueValue}</strong>
        </p>
      )}
      {winnerIds.length > 1 && (
        <p className="te-leaderboard__tie">It's a tie!</p>
      )}
      <div className="te-leaderboard__list">
        {leaderboard.map((entry, i) => (
          <LeaderboardRow
            key={entry.playerId}
            rank={i + 1}
            entry={entry}
            isWinner={winnerIds.includes(entry.playerId)}
            medalEmoji={medalEmojiForPodium(podium, playerCount, entry.playerName)}
          />
        ))}
      </div>
    </div>
  );
}

interface LeaderboardRowProps {
  rank: number;
  entry: TradingExchangeLeaderboardEntry;
  isWinner: boolean;
  medalEmoji: string;
}

function LeaderboardRow({ rank, entry, isWinner, medalEmoji }: LeaderboardRowProps) {
  const textClass = usePlayerTextClass();
  const pnlClass = entry.pnl > 0
    ? 'te-pnl--positive'
    : entry.pnl < 0 ? 'te-pnl--negative' : '';

  return (
    <div className={`te-leaderboard__row ${isWinner ? 'te-leaderboard__row--winner' : ''}`}>
      <span className="te-leaderboard__rank">{rank}.</span>
      <PlayerAvatar name={entry.playerName} playerId={entry.playerId} />
      <span className={`te-leaderboard__name ${textClass(entry.playerId)}`}>
        {medalEmoji} {entry.playerName}
      </span>
      <span className={`te-leaderboard__pnl ${pnlClass}`}>
        {entry.pnl > 0 ? '+' : ''}{entry.pnl.toFixed(1)}
      </span>
    </div>
  );
}
