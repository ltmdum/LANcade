import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { GameCatalogueEntry } from '@lancade/shared';
import { HowToPlaySheet } from '../../components/HowToPlaySheet';
import { whoFor } from '../../components/GameExplainer';
import { CaptivePortalContext } from '../../hooks/useCaptivePortal';

const game: GameCatalogueEntry = {
  id: 'multicat', name: 'Category Clash: Multicat', shortName: 'Multicat', family: 'Category Clash',
  tagline: 'One letter, lots of categories', medals: true, minPlayers: 1, icon: '<svg viewBox="0 0 24 24"></svg>',
  howToPlay: ['Everyone gets the same letter', 'Write a word for each category', 'Vote out the dodgy ones'],
};
const withVideo = { ...game, videoUrl: 'https://example.com/multicat.mp4', posterUrl: 'https://example.com/multicat.jpg' };

/**
 * Open the full screen video from the sheet.
 * @returns The playing video element.
 */
function openFullVideo(): HTMLVideoElement {
  render(<HowToPlaySheet game={withVideo} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Watch Multicat being played' }));
  return screen.getByRole('dialog', { name: 'Multicat video' }).querySelector('video')!;
}

afterEach(() => vi.restoreAllMocks());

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

  it("links to the server's own copy of the guide in captive-portal mode, in the same window, since the sign-in window can't open another", () => {
    render(<CaptivePortalContext.Provider value={true}><HowToPlaySheet game={game} onClose={vi.fn()} /></CaptivePortalContext.Provider>);
    const guide = screen.getByRole('link', { name: 'Full guide ›' });
    expect(guide).toHaveAttribute('href', '/docs/games/multicat.html');
    expect(guide).not.toHaveAttribute('target');
  });

  it('closes with Close', () => {
    const onClose = vi.fn();
    render(<HowToPlaySheet game={game} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it("shows the game's icon in the video space when there is no video", () => {
    render(<HowToPlaySheet game={game} onClose={vi.fn()} />);
    expect(screen.getByTestId('video-icon')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Watch/ })).toBeNull();
  });

  it('shows a still from the video, with a drawn play button (never an emoji), and loads none of the video until it is tapped', () => {
    const { container } = render(<HowToPlaySheet game={withVideo} onClose={vi.fn()} />);
    const tile = screen.getByRole('button', { name: 'Watch Multicat being played' });
    expect(tile.querySelector('img')).toHaveAttribute('src', withVideo.posterUrl);
    expect(tile.querySelector('svg.play-icon')).toBeInTheDocument();
    expect(container.querySelector('video')).toBeNull();
  });

  it('shows just the play button for a video without a still', () => {
    render(<HowToPlaySheet game={{ ...withVideo, posterUrl: undefined }} onClose={vi.fn()} />);
    const tile = screen.getByRole('button', { name: 'Watch Multicat being played' });
    expect(tile.querySelector('img')).toBeNull();
    expect(tile.querySelector('svg.play-icon')).toBeInTheDocument();
  });

  it("shows the game's icon instead when the still can't load, as without internet", () => {
    const { container } = render(<HowToPlaySheet game={withVideo} onClose={vi.fn()} />);
    fireEvent.error(container.querySelector('img')!);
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

  it('starts the video by itself once enough has loaded, showing it is loading until then', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const video = openFullVideo();
    expect(screen.getByRole('button', { name: 'Loading the video' })).toBeInTheDocument();
    fireEvent.canPlay(video);
    expect(play).toHaveBeenCalled();
    fireEvent.playing(video);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
  });

  it("shows the play button to tap when the phone won't start the video by itself", async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('NotAllowedError'));
    fireEvent.canPlay(openFullVideo());
    expect((await screen.findByRole('button', { name: 'Play' })).querySelector('svg.play-icon')).toBeInTheDocument();
  });

  it('pauses and plays again with a tap anywhere on the video', () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const video = openFullVideo();
    fireEvent.playing(video);
    Object.defineProperty(video, 'paused', { configurable: true, value: false });
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(pause).toHaveBeenCalled();
    Object.defineProperty(video, 'paused', { configurable: true, value: true });
    fireEvent.pause(video);
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(play).toHaveBeenCalled();
  });

  it('shows the spinner while the video catches up, and the play button to play again once it ends', () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const video = openFullVideo();
    fireEvent.playing(video);
    fireEvent.waiting(video);
    expect(screen.getByRole('button', { name: 'Loading the video' })).toBeInTheDocument();
    fireEvent.playing(video);
    fireEvent.ended(video);
    expect(screen.getByRole('button', { name: 'Play' }).querySelector('svg.play-icon')).toBeInTheDocument();
  });

  it('shows how far through the video is and how long it runs, in minutes and seconds', () => {
    const video = openFullVideo();
    Object.defineProperty(video, 'duration', { value: 84.6 });
    fireEvent.loadedMetadata(video);
    expect(screen.getByText('0:00')).toBeInTheDocument();
    expect(screen.getByText('1:25')).toBeInTheDocument();
    Object.defineProperty(video, 'currentTime', { configurable: true, value: 12.4 });
    fireEvent.timeUpdate(video);
    expect(screen.getByText('0:12')).toBeInTheDocument();
  });

  it('rewinds or skips ahead with the seek bar', () => {
    const video = openFullVideo();
    Object.defineProperty(video, 'duration', { value: 84.6 });
    fireEvent.loadedMetadata(video);
    let at = 0;
    Object.defineProperty(video, 'currentTime', { configurable: true, get: () => at, set: (value: number) => { at = value; } });
    fireEvent.change(screen.getByRole('slider', { name: 'Position in the video' }), { target: { value: '40' } });
    expect(at).toBe(40);
    expect(screen.getByText('0:40')).toBeInTheDocument();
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
