import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { shrinkMedia } from '../shrink-media.js';
import { checkMedia, docsFolder, fixture } from './docs-folder.js';

/** What the stand-in for ffmpeg writes, by the extension it saves as. */
const SHRUNK = { '.webp': 'vp8-270.webp', '.mp4': 'video-360.mp4', '.jpg': 'still-360.jpg' };

describe('shrinking the media', () => {
  it('encodes each file over the settings once, as WebP for screenshots, and relinks the guides', () => {
    const docs = docsFolder({
      'games/screenshots/quickfire/lobby.jpg': 'still-360.jpg',
      'games/screenshots/quickfire/round.webp': 'vp8-270.webp',
      'videos/quickfire.mp4': 'video-362.mp4',
      'videos/quickfire.jpg': 'still-362.jpg',
      'videos/medals.mp4': 'video-360.mp4',
    });
    const guide = path.join(docs, 'games', 'quickfire.html');
    fs.writeFileSync(guide, '<img src="screenshots/quickfire/lobby.jpg"><img src="screenshots/quickfire/round.webp">');
    const encoded = [];
    const encode = (input, output) => {
      encoded.push(path.relative(docs, input));
      fs.copyFileSync(fixture(SHRUNK[path.extname(output)]), output);
    };

    shrinkMedia(docs, encode);
    shrinkMedia(docs, encode);

    expect(encoded.sort()).toEqual(['games/screenshots/quickfire/lobby.jpg', 'videos/quickfire.jpg', 'videos/quickfire.mp4']);
    expect(fs.readFileSync(guide, 'utf-8')).toBe('<img src="screenshots/quickfire/lobby.webp"><img src="screenshots/quickfire/round.webp">');
    expect(checkMedia(docs).status).toBe(0);
  });
});
