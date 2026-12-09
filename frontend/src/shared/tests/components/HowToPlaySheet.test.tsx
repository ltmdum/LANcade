import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { GameCatalogueEntry } from '@lancade/shared';
import { HowToPlaySheet, whoFor } from '../../components/HowToPlaySheet';

const game: GameCatalogueEntry = {
  id: 'multicat', name: 'Category Clash: Multicat', shortName: 'Multicat', family: 'Category Clash',
  tagline: 'One letter, lots of categories', medals: true, minPlayers: 1, icon: '<svg viewBox="0 0 24 24"></svg>',
  howToPlay: ['Everyone gets the same letter', 'Write a word for each category', 'Vote out the dodgy ones'],
};
const withVideo = { ...game, videoUrl: 'https://example.com/multicat.mp4' };

describe('whoFor', () => {
  it('says how many can play, and whether it awards medals', () => {
    expect(whoFor(game)).toBe('1+ players · Medals');
    expect(whoFor({ ...game, minPlayers: 2, maxPlayers: 8, medals: false })).toBe('2–8 players');
  });
});

describe('HowToPlaySheet', () => {
  it('shows the game, who it is for, and its three lines', () => {
    render(<HowToPlaySheet game={game} onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'How to play Multicat' })).toBeInTheDocument();
    expect(screen.getByText('Category Clash')).toBeInTheDocument();
    expect(screen.getByText('Multicat')).toBeInTheDocument();
    expect(screen.getByText('1+ players · Medals')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(game.howToPlay);
  });

  it('links to the full guide on the website, in a new tab', () => {
    render(<HowToPlaySheet game={game} onClose={vi.fn()} />);
    const guide = screen.getByRole('link', { name: 'Full guide ›' });
    expect(guide).toHaveAttribute('href', 'https://ltmdum.github.io/LANcade/games/multicat.html');
    expect(guide).toHaveAttribute('target', '_blank');
  });

  it('closes with Close', () => {
    const onClose = vi.fn();
    render(<HowToPlaySheet game={game} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('shows another action instead of Close when given one', () => {
    render(<HowToPlaySheet game={game} onClose={vi.fn()} action={<button type="button">Play Multicat</button>} />);
    expect(screen.getByRole('button', { name: 'Play Multicat' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });

  it("shows the game's icon in the video space when there is no video", () => {
    render(<HowToPlaySheet game={game} onClose={vi.fn()} />);
    expect(screen.getByTestId('video-icon')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Watch/ })).toBeNull();
  });

  it("shows the game's icon instead when the video can't load, as without internet", () => {
    const { container } = render(<HowToPlaySheet game={withVideo} onClose={vi.fn()} />);
    fireEvent.error(container.querySelector('video')!);
    expect(screen.getByTestId('video-icon')).toBeInTheDocument();
  });

  it('plays the video almost full screen when the thumbnail is tapped', () => {
    render(<HowToPlaySheet game={withVideo} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Watch Multicat being played' }));
    const full = screen.getByRole('dialog', { name: 'Multicat video' });
    expect(full.querySelector('video')).toHaveAttribute('src', withVideo.videoUrl);
    fireEvent.click(screen.getByRole('button', { name: 'Close the video' }));
    expect(screen.queryByRole('dialog', { name: 'Multicat video' })).toBeNull();
  });

  it('closes just the video with Escape, leaving the sheet open', () => {
    const onClose = vi.fn();
    render(<HowToPlaySheet game={withVideo} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Watch Multicat being played' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Multicat video' })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("says the video needs internet when it can't play", () => {
    render(<HowToPlaySheet game={withVideo} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Watch Multicat being played' }));
    fireEvent.error(screen.getByRole('dialog', { name: 'Multicat video' }).querySelector('video')!);
    expect(screen.getByText('The video needs an internet connection.')).toBeInTheDocument();
  });
});
