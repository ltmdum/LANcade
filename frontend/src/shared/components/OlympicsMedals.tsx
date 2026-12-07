import type { MedalTally } from '@lancade/shared';
import { Panel } from './Panel';
import { PlayerAvatar } from './PlayerAvatar';
import './OlympicsMedals.css';

interface OlympicsMedalsProps {
  tally: MedalTally;
  players: { id: string; name: string }[];
  playerName?: string;
  /** Each player's colour, by ID. */
  colours?: Record<string, number>;
}

/**
 * The medal tally: every player here and everyone who has won a medal this
 * session, most golds first. People who have left are shown without a colour.
 * @param props The tally, the players here, the viewer's name and everyone's colours.
 * @returns Medal tally element, or nothing when there's nobody to show.
 */
export function OlympicsMedals({ tally, players, playerName, colours = {} }: OlympicsMedalsProps) {
  const colourByName = new Map(players.map((p) => [p.name, colours[p.id]]));
  const playerNames = [...new Set([
    ...Object.keys(tally),
    ...players.map(p => p.name),
  ])];

  const entries = playerNames
    .map(name => ({
      name,
      medals: tally[name] || { gold: 0, silver: 0, bronze: 0, total: 0 },
    }))
    .sort((a, b) => b.medals.gold - a.medals.gold || b.medals.silver - a.medals.silver || b.medals.bronze - a.medals.bronze);

  if (entries.length === 0) return null;

  return (
    <Panel title="Medal Tally">
      <table className="olympics-medals-table">
        <thead>
          <tr>
            <th>Player</th>
            <th aria-label="Gold">🥇</th>
            <th aria-label="Silver">🥈</th>
            <th aria-label="Bronze">🥉</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {entries.map(({ name, medals }) => (
            <tr key={name} className={name === playerName ? 'olympics-current-player' : undefined}>
              <td className="olympics-player-name">
                <span className="olympics-player">
                  <PlayerAvatar name={name} colour={colourByName.get(name)} />
                  <span className="name-cut">{name}</span>
                </span>
              </td>
              <td className="olympics-medal-count">{medals.gold}</td>
              <td className="olympics-medal-count">{medals.silver}</td>
              <td className="olympics-medal-count">{medals.bronze}</td>
              <td className="olympics-medal-count">{medals.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
