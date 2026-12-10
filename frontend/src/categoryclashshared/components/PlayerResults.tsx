import { Panel } from '../../shared/components/Panel';
import type { PlayerWordResult } from '@lancade/shared';
import { joinNames } from '../../shared/utils/joinNames';
import './PlayerResults.css';

interface PlayerResultsProps {
  words: PlayerWordResult[];
  /** For multi-category games, show the category under each word */
  showCategory?: boolean;
}

/**
 * What happened to a word, in a few words, for the right of its row.
 * @param word The word's result.
 * @returns The outcome element.
 */
function Outcome({ word }: { word: PlayerWordResult }) {
  if (word.status === 'accepted') {
    return (
      <span className="player-results-outcome">
        {word.downvotedByNames.length > 0 && <span className="player-results-note">{joinNames(word.downvotedByNames)} voted against</span>}
        <span className="player-results-tick" aria-label="Scored">✓</span>
      </span>
    );
  }
  let reason = 'Not accepted';
  if (word.blockedByName) reason = `Taken by ${word.blockedByName}`;
  else if (word.status === 'voted_out') reason = `Rejected by ${joinNames(word.downvotedByNames)}`;
  return <span className="player-results-outcome player-results-reason">{reason}</span>;
}

/**
 * The player's words, one per row: scored words first with a tick, then the rest with why they
 * didn't score (taken by someone else, or rejected in the vote).
 * @param props Player results props.
 * @returns Player results element.
 */
export function PlayerResults({ words, showCategory = false }: PlayerResultsProps) {
  if (words.length === 0) {
    return (
      <Panel title="Your Results">
        <p>No words this round.</p>
      </Panel>
    );
  }
  const scored = words.filter((word) => word.status === 'accepted');
  const missed = words.filter((word) => word.status !== 'accepted');

  return (
    <Panel title="Your Results">
      <p className="player-results-summary">{scored.length} of {words.length} words scored</p>
      <ul className="player-results-list">
        {[...scored, ...missed].map((word) => (
          <li key={`${word.word}-${word.category ?? ''}`} className={`player-results-row${word.status === 'accepted' ? '' : ' player-results-row-missed'}`}>
            <span className="player-results-word-cell">
              <span className="player-results-word">{word.word}</span>
              {showCategory && word.category && <span className="player-results-category">{word.category}</span>}
            </span>
            <Outcome word={word} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}
