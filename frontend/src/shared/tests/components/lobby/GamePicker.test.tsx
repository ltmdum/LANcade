import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GamePicker, playersLine } from '../../../components/lobby/GamePicker';

const game = (id: string, shortName: string, minPlayers: number, medals = true, family?: string) => ({
  id, name: shortName, shortName, family, tagline: `${shortName} tagline`, howToPlay: [`${id} one`, `${id} two`, `${id} three`], icon: '<svg/>', medals, minPlayers,
});
const games = [game('quickfire', 'Quick Fire', 2, true, 'Category Clash'), game('doublebluff', 'Double Bluff', 3, true, 'Undercover Agent'), game('telepathy', 'Telepathy', 2, false)];

describe('GamePicker', () => {
  const base = { games, selectedGameId: 'quickfire', playerCount: 2, onBack: () => {}, onChoose: () => {} };

  it('shows every game as a card with its tagline and who it is for', () => {
    render(<GamePicker {...base} />);
    expect(screen.getByRole('heading', { name: 'Choose a game' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Quick Fire/ })).toHaveTextContent('Quick Fire tagline2+ players · Medals');
    expect(screen.getByRole('button', { name: /Telepathy/ })).toHaveTextContent('2+ players');
    expect(screen.getByRole('button', { name: /Quick Fire/ })).toHaveAttribute('aria-current', 'true');
  });

  it('says which games need more players than are here, without dimming them', () => {
    render(<GamePicker {...base} />);
    expect(screen.getByRole('button', { name: /Double Bluff/ })).toHaveTextContent('Needs 3+ players');
    expect(screen.getByRole('button', { name: /Double Bluff/ })).not.toHaveClass('lobby-game-card-dim');
  });

  it('goes back to the lobby', () => {
    const onBack = vi.fn();
    render(<GamePicker {...base} onBack={onBack} />);
    fireEvent.click(screen.getByRole('button', { name: '‹ Back' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('previews a tapped game and switches to it, rather than seeming to start it', () => {
    const onChoose = vi.fn();
    render(<GamePicker {...base} onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name: /Telepathy/ }));
    const preview = screen.getByRole('dialog', { name: 'How to play Telepathy' });
    expect(preview).toHaveTextContent('telepathy onetelepathy twotelepathy three');
    expect(preview).not.toHaveTextContent('Medals');
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Telepathy' }));
    expect(onChoose).toHaveBeenCalledWith('telepathy');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('offers to keep the game that is already chosen', () => {
    const onChoose = vi.fn();
    render(<GamePicker {...base} onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name: /Quick Fire/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Keep Quick Fire' }));
    expect(onChoose).toHaveBeenCalledWith('quickfire');
  });

  it("shows a game's family and medals in its preview", () => {
    render(<GamePicker {...base} />);
    fireEvent.click(screen.getByRole('button', { name: /Quick Fire/ }));
    const preview = screen.getByRole('dialog', { name: 'How to play Quick Fire' });
    expect(preview).toHaveTextContent('Category Clash');
    expect(preview).toHaveTextContent('Medals');
  });

  it('chooses a game that needs more players, saying it needs them to start', () => {
    const onChoose = vi.fn();
    render(<GamePicker {...base} onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name: /Double Bluff/ }));
    const preview = screen.getByRole('dialog', { name: 'How to play Double Bluff' });
    expect(preview).toHaveTextContent('Needs 3+ players to start');
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Double Bluff' }));
    expect(onChoose).toHaveBeenCalledWith('doublebluff');
  });

  it('says nothing about players when there are enough', () => {
    render(<GamePicker {...base} />);
    fireEvent.click(screen.getByRole('button', { name: /Telepathy/ }));
    expect(screen.getByRole('dialog', { name: 'How to play Telepathy' })).not.toHaveTextContent('to start');
  });

  it('closes the preview without choosing', () => {
    const onChoose = vi.fn();
    render(<GamePicker {...base} onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name: /Telepathy/ }));
    fireEvent.click(screen.getByTestId('sheet-scrim'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onChoose).not.toHaveBeenCalled();
  });
});

describe('playersLine', () => {
  it('says how many players a game is for, and whether it awards medals', () => {
    expect(playersLine(games[0], 4)).toBe('2+ players · Medals');
    expect(playersLine(games[2], 4)).toBe('2+ players');
    expect(playersLine(games[1], 2)).toBe('Needs 3+ players');
  });
});

describe('GamePicker scrolling', () => {
  it('opens at the top of the page', () => {
    document.documentElement.scrollTop = 400;
    render(<GamePicker games={games} selectedGameId="quickfire" playerCount={2} onBack={() => {}} onChoose={() => {}} />);
    expect(document.documentElement.scrollTop).toBe(0);
  });
});
