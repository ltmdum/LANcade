import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import type { GameCatalogueEntry } from '@lancade/shared';
import { GameCarousel, type PlayableGame } from '../../../components/lobby/GameCarousel';
import { nearestCard } from '../../../components/lobby/useCarouselRow';
import { playersLine } from '../../../components/lobby/playersLine';

const game = (id: string, shortName: string, minPlayers: number, medals = true, family?: string): GameCatalogueEntry => ({
  id, name: shortName, shortName, family, tagline: `${shortName} tagline`, howToPlay: [`${id} one`, `${id} two`, `${id} three`],
  icon: '<svg/>', medals, minPlayers, videoUrl: `/videos/${id}.mp4`, posterUrl: `/videos/${id}.jpg`,
});
const games = [game('quickfire', 'Quick Fire', 2, true, 'Category Clash'), game('doublebluff', 'Double Bluff', 3, true, 'Undercover Agent'), game('telepathy', 'Telepathy', 2, false), game('ninedash', 'Nine Dash', 1)];

/**
 * The next game on the server, as the lobby knows it.
 * @param id The game's ID.
 * @returns The game.
 */
const nextGame = (id: string): PlayableGame => {
  const found = games.find((candidate) => candidate.id === id)!;
  return { id, shortName: found.shortName, minPlayers: found.minPlayers };
};

/** Each card is 300px wide with 10px between, so card i sits at 32 + 310i in a 364px row. */
const CARD_WIDTH = 300;
const cardLeft = (index: number) => 32 + index * 310;

/**
 * Lay the row out as a browser would, since jsdom has no layout.
 * @returns The row.
 */
function layOut(): HTMLElement {
  const row = document.querySelector('.game-carousel') as HTMLElement;
  Object.defineProperty(row, 'clientWidth', { configurable: true, value: 364 });
  Array.from(row.children).forEach((card, index) => {
    Object.defineProperty(card, 'offsetLeft', { configurable: true, value: cardLeft(index) });
    Object.defineProperty(card, 'offsetWidth', { configurable: true, value: CARD_WIDTH });
  });
  return row;
}

/**
 * Swipe the row so a card rests in the middle.
 * @param row The row.
 * @param index The card's index.
 */
function swipeTo(row: HTMLElement, index: number): void {
  Object.defineProperty(row, 'scrollLeft', { configurable: true, value: cardLeft(index) - 32 });
  fireEvent.scroll(row);
}

describe('GameCarousel', () => {
  const base = {
    games, selected: nextGame('quickfire'), playerCount: 2, options: <p>Time per round 1:30</p>, onChoose: async () => true,
    play: (playable: PlayableGame) => <button type="button">{`Play ${playable.shortName}`}</button>,
  };
  let scrollTo: ReturnType<typeof vi.fn>;

  /**
   * Choosing, as the server takes it.
   * @returns The mock.
   */
  const chooser = () => vi.fn(async (_gameId: string) => true);

  beforeEach(() => {
    scrollTo = vi.fn();
    HTMLElement.prototype.scrollTo = scrollTo as unknown as typeof HTMLElement.prototype.scrollTo;
  });

  it('shows every game as a card, explained, and which one of how many is showing', () => {
    render(<GameCarousel {...base} />);
    expect(screen.getAllByRole('article').map((card) => card.getAttribute('aria-label'))).toEqual(['Quick Fire', 'Double Bluff', 'Telepathy', 'Nine Dash']);
    expect(screen.getByRole('article', { name: 'Quick Fire' })).toHaveTextContent('quickfire onequickfire twoquickfire three');
    expect(screen.getByRole('heading', { name: 'Next game · 1 of 4' })).toBeInTheDocument();
  });

  it('opens on the next game', () => {
    render(<GameCarousel {...base} selected={nextGame('telepathy')} />);
    expect(screen.getByRole('heading', { name: 'Next game · 3 of 4' })).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalled();
  });

  it('says which games need more players', () => {
    render(<GameCarousel {...base} />);
    expect(screen.getByRole('article', { name: 'Double Bluff' })).toHaveTextContent('Needs 3+ players');
  });

  it('makes whichever game a swipe brings to the middle the next game, straight away', () => {
    const onChoose = chooser();
    render(<GameCarousel {...base} onChoose={onChoose} />);
    const row = layOut();
    swipeTo(row, 1);
    expect(onChoose).toHaveBeenLastCalledWith('doublebluff');
    swipeTo(row, 2);
    expect(onChoose).toHaveBeenLastCalledWith('telepathy');
    expect(screen.getByRole('heading', { name: 'Next game · 3 of 4' })).toBeInTheDocument();
  });

  it('chooses nothing while the next game stays in the middle', () => {
    const onChoose = chooser();
    render(<GameCarousel {...base} onChoose={onChoose} />);
    swipeTo(layOut(), 0);
    swipeTo(layOut(), 0);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('chooses the next game again when a swipe comes back to it before the server has the other', () => {
    const onChoose = chooser();
    render(<GameCarousel {...base} onChoose={onChoose} />);
    const row = layOut();
    swipeTo(row, 1);
    swipeTo(row, 0);
    expect(onChoose.mock.calls).toEqual([['doublebluff'], ['quickfire']]);
  });

  it('steps through the games with the arrows, which stop at either end', () => {
    const onChoose = chooser();
    render(<GameCarousel {...base} onChoose={onChoose} />);
    layOut();
    expect(screen.getByRole('button', { name: 'Previous game' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Next game' }));
    expect(scrollTo).toHaveBeenLastCalledWith({ left: cardLeft(1) - 32, behavior: 'smooth' });
    expect(onChoose).toHaveBeenCalledWith('doublebluff');
    fireEvent.click(screen.getByRole('button', { name: 'Nine Dash' }));
    expect(screen.getByRole('button', { name: 'Next game' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Previous game' }));
    expect(screen.getByRole('heading', { name: 'Next game · 3 of 4' })).toBeInTheDocument();
  });

  it('jumps to a game from the dots', () => {
    const onChoose = chooser();
    render(<GameCarousel {...base} onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Telepathy' }));
    expect(screen.getByRole('button', { name: 'Telepathy' })).toHaveAttribute('aria-current', 'true');
    expect(onChoose).toHaveBeenCalledWith('telepathy');
  });

  it('chooses none of the games a jump scrolls past on the way', () => {
    const onChoose = chooser();
    render(<GameCarousel {...base} onChoose={onChoose} />);
    const row = layOut();
    fireEvent.click(screen.getByRole('button', { name: 'Nine Dash' }));
    swipeTo(row, 1);
    swipeTo(row, 2);
    swipeTo(row, 3);
    expect(onChoose.mock.calls).toEqual([['ninedash']]);
    swipeTo(row, 2);
    expect(onChoose).toHaveBeenLastCalledWith('telepathy');
  });

  it('lets a finger take over from a jump that is still scrolling', () => {
    const onChoose = chooser();
    render(<GameCarousel {...base} onChoose={onChoose} />);
    const row = layOut();
    fireEvent.click(screen.getByRole('button', { name: 'Nine Dash' }));
    fireEvent.pointerDown(row);
    swipeTo(row, 1);
    expect(onChoose).toHaveBeenLastCalledWith('doublebluff');
  });

  it('jumps to a game from All games, and closes the list', () => {
    const onChoose = chooser();
    render(<GameCarousel {...base} onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name: 'All games' }));
    const list = screen.getByRole('dialog', { name: 'All games' });
    expect(list).toHaveTextContent('Double BluffNeeds 3+ players');
    fireEvent.click(within(list).getByRole('button', { name: /^Nine Dash/ }));
    expect(screen.queryByRole('dialog', { name: 'All games' })).toBeNull();
    expect(onChoose).toHaveBeenCalledWith('ninedash');
  });

  it('closes All games without changing anything', () => {
    const onChoose = chooser();
    render(<GameCarousel {...base} onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name: 'All games' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'All games' })).toBeNull();
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('goes back to the next game when the server turns a choice down', async () => {
    render(<GameCarousel {...base} onChoose={async () => false} />);
    swipeTo(layOut(), 2);
    expect(screen.getByRole('heading', { name: 'Next game · 3 of 4' })).toBeInTheDocument();
    await act(async () => {});
    expect(screen.getByRole('heading', { name: 'Next game · 1 of 4' })).toBeInTheDocument();
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, behavior: 'auto' });
  });

  it("shows the next game's options once, under the cards, so every card is the same height", () => {
    render(<GameCarousel {...base} />);
    expect(screen.getAllByText('Time per round 1:30')).toHaveLength(1);
    for (const card of screen.getAllByRole('article')) expect(card).not.toHaveTextContent('Time per round 1:30');
  });

  it("links every card to its game's full guide, under the three lines beside the video", () => {
    render(<GameCarousel {...base} />);
    expect(screen.getAllByRole('link', { name: 'Full guide ›' })).toHaveLength(4);
    const card = screen.getByRole('article', { name: 'Telepathy' });
    expect(card.querySelector('.how-to-play-text')).toContainElement(within(card).getByRole('link', { name: 'Full guide ›' }));
  });

  it('puts the options under the arrows and dots, then Play', () => {
    render(<GameCarousel {...base} />);
    const options = screen.getByText('Time per round 1:30');
    expect(options.previousElementSibling).toHaveClass('game-carousel-steps');
    expect(options.nextElementSibling).toHaveTextContent('Play Quick Fire');
  });

  it('has one Play button, outside the cards, for the game in the middle', () => {
    render(<GameCarousel {...base} />);
    expect(screen.getAllByRole('button', { name: /^Play / }).map((button) => button.textContent)).toEqual(['Play Quick Fire']);
    for (const card of screen.getAllByRole('article')) expect(within(card).queryByRole('button', { name: /^Play / })).toBeNull();
    swipeTo(layOut(), 1);
    expect(screen.getByRole('button', { name: 'Play Double Bluff' })).toBeInTheDocument();
  });

  it("shows each game's still to tap, and plays none of the videos until one is tapped", () => {
    const { container } = render(<GameCarousel {...base} />);
    expect(screen.getAllByRole('button', { name: /^Watch .* being played$/ })).toHaveLength(4);
    expect(container.querySelector('video')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Watch Telepathy being played' }));
    expect(screen.getByRole('dialog', { name: 'Telepathy video' }).querySelector('video')).toHaveAttribute('src', '/videos/telepathy.mp4');
  });

  it('follows the next game when it changes some other way', () => {
    const { rerender } = render(<GameCarousel {...base} />);
    rerender(<GameCarousel {...base} selected={nextGame('ninedash')} />);
    expect(screen.getByRole('heading', { name: 'Next game · 4 of 4' })).toBeInTheDocument();
  });

  it('leaves a move to finish its scroll when the server takes the game', () => {
    const { rerender } = render(<GameCarousel {...base} />);
    layOut();
    fireEvent.click(screen.getByRole('button', { name: 'Next game' }));
    rerender(<GameCarousel {...base} selected={nextGame('doublebluff')} />);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenLastCalledWith({ left: cardLeft(1) - 32, behavior: 'smooth' });
  });

  it('stays on a game it is about to choose, rather than jumping back', () => {
    const { rerender } = render(<GameCarousel {...base} />);
    swipeTo(layOut(), 2);
    rerender(<GameCarousel {...base} selected={nextGame('doublebluff')} />);
    expect(screen.getByRole('heading', { name: 'Next game · 3 of 4' })).toBeInTheDocument();
  });

  it('follows the next game again once the server has the one chosen, without scrolling to it twice', () => {
    const { rerender } = render(<GameCarousel {...base} />);
    const row = layOut();
    swipeTo(row, 2);
    scrollTo.mockClear();
    rerender(<GameCarousel {...base} selected={nextGame('telepathy')} />);
    expect(scrollTo).not.toHaveBeenCalled();
    rerender(<GameCarousel {...base} selected={nextGame('ninedash')} />);
    expect(screen.getByRole('heading', { name: 'Next game · 4 of 4' })).toBeInTheDocument();
  });

  it("shows the next game's name until the games arrive", () => {
    render(<GameCarousel {...base} games={[]} />);
    expect(screen.getByRole('region', { name: 'Next game' })).toHaveTextContent('Quick FireTime per round 1:30Play Quick Fire');
    expect(screen.queryByRole('button', { name: 'All games' })).toBeNull();
  });

});

describe('nearestCard', () => {
  const cards = [0, 1, 2].map((index) => ({ left: cardLeft(index), width: CARD_WIDTH }));

  it('picks the card whose middle is nearest the middle of the row', () => {
    expect(nearestCard(0, 364, cards)).toBe(0);
    expect(nearestCard(cardLeft(1) - 32, 364, cards)).toBe(1);
    expect(nearestCard(cardLeft(1) - 32 + 160, 364, cards)).toBe(2);
    expect(nearestCard(cardLeft(1) - 32 + 150, 364, cards)).toBe(1);
  });
});

describe('playersLine', () => {
  it('says who a game is for, or how many more players it needs', () => {
    expect(playersLine(games[0], 4)).toBe('2+ players · Medals');
    expect(playersLine(games[2], 4)).toBe('2+ players');
    expect(playersLine(games[1], 2)).toBe('Needs 3+ players');
  });
});
