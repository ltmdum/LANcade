#!/usr/bin/env node

/**
 * Shrinks the full guides' screenshots and the demo videos and their stills in docs/ to the
 * settings below, with ffmpeg. Files already at them are skipped, so nothing is encoded twice.
 * Screenshots become WebP, and the guides' links follow. Run it before committing new media;
 * CI runs check-media.js, which fails anything over the settings.
 *
 *   node scripts/shrink-media.js
 */

import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { mediaOverSettings, SCREENSHOT_WIDTH, VIDEO_WIDTH } from './media.js';

/**
 * The ffmpeg settings for each kind of file, by the extension it is saved as: screenshots,
 * demo videos and their stills. Chosen on a phone in https://github.com/ltmdum/LANcade/issues/26.
 */
const SETTINGS = {
  '.webp': ['-vf', `scale=${SCREENSHOT_WIDTH}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', '50', '-compression_level', '6'],
  '.mp4': [
    '-vf', `fps=10,scale=${VIDEO_WIDTH}:-2:flags=lanczos`, '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '35',
    '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart',
  ],
  '.jpg': ['-vf', `scale=${VIDEO_WIDTH}:-2:flags=lanczos`, '-q:v', '4'],
};

/**
 * Shrinks every screenshot, demo video and still in a docs folder that isn't at the settings,
 * saving screenshots as WebP, then points the guides' links at the WebP screenshots.
 * @param {string} docsDir The docs folder.
 * @param {(input: string, output: string) => void} encode Encodes one file to the settings for
 *   its output's extension.
 */
export function shrinkMedia(docsDir, encode = ffmpeg) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'shrink-media-'));
  try {
    for (const { file, screenshot } of mediaOverSettings(docsDir)) {
      const target = screenshot ? path.join(path.dirname(file), `${path.parse(file).name}.webp`) : file;
      const shrunk = path.join(temp, path.basename(target));
      encode(file, shrunk);
      fs.copyFileSync(shrunk, target);
      if (target !== file) fs.rmSync(file);
      console.log(`Shrank ${path.relative(process.cwd(), target)}`);
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
  relinkGuides(path.join(docsDir, 'games'));
}

/**
 * Encodes one file with ffmpeg, using two threads so the computer stays usable meanwhile.
 * @param {string} input The file.
 * @param {string} output Where to save it; its extension picks the settings.
 */
function ffmpeg(input, output) {
  const settings = SETTINGS[path.extname(output)];
  if (!settings) throw new Error(`No settings for ${output}`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', input, ...settings, '-threads', '2', output], { stdio: 'inherit' });
}

/**
 * Points the full guides' links to JPEG or PNG screenshots at their WebP copies.
 * @param {string} guidesDir The folder of full guides.
 */
function relinkGuides(guidesDir) {
  for (const name of fs.readdirSync(guidesDir).filter((file) => file.endsWith('.html'))) {
    const guide = path.join(guidesDir, name);
    const html = fs.readFileSync(guide, 'utf-8');
    const relinked = html.replace(/(src="screenshots\/[^"]+)\.(?:jpe?g|png)"/g, '$1.webp"');
    if (relinked !== html) fs.writeFileSync(guide, relinked);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  shrinkMedia(path.join(import.meta.dirname, '..', 'docs'));
}
