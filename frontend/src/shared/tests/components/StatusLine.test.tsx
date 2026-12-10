import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { QuickFireActivePanel } from '../../../quickFire/components/QuickFireActivePanel';
import { RacingPanel } from '../../../alphabetRace/components/RacingPanel';
import { LastWordStandingActivePanel } from '../../../lastWordStanding/components/LastWordStandingActivePanel';

const noop = () => {};
const word = { wordInput: '', onWordInputChange: noop, onWordSubmit: noop };

/**
 * The status line's text in a panel with no message yet.
 * @param ui The panel.
 * @param selector The status line's class.
 */
function emptyStatusText(ui: React.ReactElement, selector: string) {
  const { container } = render(ui);
  return container.querySelector(selector)?.textContent;
}

describe('the status line above the word box', () => {
  // A blank line, not nothing, so "Accepted." appearing doesn't push the box down.
  it('keeps its line in Quick Fire when there is no message', () => {
    expect(emptyStatusText(<QuickFireActivePanel letter="R" countdown="01:30" statusMessage="" myScore={0} isGameMaster={false} timeUp={false} onNewLetter={noop} {...word} />, '.categoryclash1-status-message')).toBe(' ');
  });

  it('keeps its line in Alphabet Race when there is no message', () => {
    expect(emptyStatusText(<RacingPanel currentLetter="R" category="Animals" isEligible statusMessage="" {...word} />, '.alphabet-race-status')).toBe(' ');
  });

  it('keeps its line in Last Word Standing when there is no message', () => {
    expect(emptyStatusText(<LastWordStandingActivePanel playerName="Sam" currentPlayerName="Sam" lastChance={false} letter="R" countdown="00:10" statusMessage="" isCurrentPlayer isEliminated={false} {...word} />, '.wordrush-active-status')).toBe(' ');
  });
});
