import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { QuickFireActivePanel } from '../../../quickFire/components/QuickFireActivePanel';
import { RacingPanel } from '../../../alphabetRace/components/RacingPanel';
import { LastWordStandingActivePanel } from '../../../lastWordStanding/components/LastWordStandingActivePanel';
import { MulticatActivePanel } from '../../../multicat/components/MulticatActivePanel';
import { StatusLine } from '../../components/StatusLine';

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

  it('keeps its line in Multicat when there is no message', () => {
    expect(emptyStatusText(multicat(''), '.categoryclash2-status-message')).toBe(' ');
  });

  it('shows the message grey, green after an accepted word, and red after a rejected one', () => {
    const { container, rerender } = render(<StatusLine className="line" message="Hello" />);
    const line = () => container.querySelector('.line');
    expect(line()).toHaveClass('status-line');
    expect(line()).not.toHaveClass('status-line-success', 'status-line-error');
    rerender(<StatusLine className="line" message="Accepted." status="success" />);
    expect(line()).toHaveClass('status-line-success');
    rerender(<StatusLine className="line" message="Already used by Jane." status="error" />);
    expect(line()).toHaveClass('status-line-error');
  });

  it("colours Quick Fire's and Multicat's message after a word", () => {
    const quickFire = render(<QuickFireActivePanel letter="R" countdown="01:30" statusMessage="Accepted." submitStatus="success" myScore={0} isGameMaster={false} timeUp={false} onNewLetter={noop} {...word} />);
    expect(quickFire.container.querySelector('.categoryclash1-status-message')).toHaveClass('status-line-success');
    const multicatPanel = render(multicat('Word must start with R.', 'error'));
    expect(multicatPanel.container.querySelector('.categoryclash2-status-message')).toHaveClass('status-line-error');
  });
});

/**
 * Multicat's panel with a message.
 * @param statusMessage The message.
 * @param submitStatus How the last word went.
 * @returns The panel.
 */
function multicat(statusMessage: string, submitStatus: 'success' | 'error' | '' = '') {
  return (
    <MulticatActivePanel letter="R" countdown="01:30" statusMessage={statusMessage} submitStatus={submitStatus} myScore={0} isGameMaster={false}
      categories={['Animals']} timeUp={false} acceptedByCategory={new Map()} wordInputs={{}} onInputChange={noop} onWordSubmit={noop} onNewLetter={noop} />
  );
}
