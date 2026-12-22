import { describe, it, expect } from 'vitest';
import { checkMedia, docsFolder } from './docs-folder.js';

describe('the media check', () => {
  it('fails each screenshot that is not a WebP at most 270 px wide, and each video or still over 360 px', () => {
    const over = {
      'games/screenshots/quickfire/lobby.jpg': 'still-360.jpg',
      'games/screenshots/quickfire/wide.webp': 'vp8-272.webp',
      'videos/quickfire.mp4': 'video-362.mp4',
      'videos/quickfire.jpg': 'still-362.jpg',
    };
    const within = {
      'games/screenshots/medals/lossy.webp': 'vp8-270.webp',
      'games/screenshots/medals/lossless.webp': 'vp8l-270.webp',
      'games/screenshots/medals/alpha.webp': 'vp8x-270.webp',
      'videos/medals.mp4': 'video-360.mp4',
      'videos/medals.jpg': 'still-360.jpg',
    };

    const { status, stdout } = checkMedia(docsFolder({ ...over, ...within }));

    expect(status).toBe(1);
    for (const file of Object.keys(over)) expect(stdout).toContain(file);
    for (const file of Object.keys(within)) expect(stdout).not.toContain(file);
  });
});
