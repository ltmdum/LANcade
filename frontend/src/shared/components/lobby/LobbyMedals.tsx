import type { MedalTally, PlayerInfo } from '@lancade/shared';
import { PlayerAvatar } from '../PlayerAvatar';

interface LobbyMedalsProps {
  tally: MedalTally;
  players: PlayerInfo[];
  colours: Record<string, number>;
}

/**
 * The medals won this party, most golds first. Shown once anyone has a medal; people who have
 * left keep theirs and are shown faded.
 * @param props The tally, who's here, and their colours.
 * @returns Medals card, or nothing before the first medal.
 */
export function LobbyMedals({ tally, players, colours }: LobbyMedalsProps) {
  const idByName = new Map(players.map((player) => [player.name, player.id]));
  const rows = Object.entries(tally)
    .filter(([, medals]) => medals.total > 0)
    .sort(([, a], [, b]) => b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze);
  if (rows.length === 0) return null;

  return (
    <section className="lobby-card">
      <table className="lobby-medals">
        <thead>
          <tr><th className="lobby-label">Medals</th><th aria-label="Gold">🥇</th><th aria-label="Silver">🥈</th><th aria-label="Bronze">🥉</th></tr>
        </thead>
        <tbody>
          {rows.map(([name, medals]) => {
            const id = idByName.get(name);
            return (
              <tr key={name} className={id ? undefined : 'lobby-medals-left'}>
                <td>
                  <span className="lobby-medals-who">
                    <PlayerAvatar name={name} colour={id ? colours[id] : undefined} />
                    <span className="name-cut">{name}</span>
                    {!id && <span className="lobby-sub">left</span>}
                  </span>
                </td>
                <td>{medals.gold}</td><td>{medals.silver}</td><td>{medals.bronze}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
