/**
 * The size limits for the full guides' screenshots and the demo videos in docs/, read from each
 * file's own header (images with image-size) so no ffmpeg is needed. Shared by check-media.js (CI)
 * and shrink-media.js.
 */

import fs from 'fs';
import path from 'path';
import { imageSize } from 'image-size';

/** The widest a full guide's screenshot may be, in pixels. */
export const SCREENSHOT_WIDTH = 270;

/** The widest a demo video or its still may be, in pixels. */
export const VIDEO_WIDTH = 360;

/** Each media folder in docs/, the formats its files may be in, and how wide they may be. */
const RULES = [
  { folder: 'games/screenshots', screenshot: true, formats: ['webp'], maxWidth: SCREENSHOT_WIDTH },
  { folder: 'videos', screenshot: false, formats: ['mp4', 'jpg'], maxWidth: VIDEO_WIDTH },
];

/**
 * Lists the screenshots, demo videos and stills in a docs folder that aren't at the settings.
 * @param {string} docsDir The docs folder.
 * @returns {{ file: string, screenshot: boolean, problem: string }[]} Each file's path, whether
 *   it is a screenshot, and what is wrong with it.
 */
export function mediaOverSettings(docsDir) {
  return RULES.flatMap(({ folder, screenshot, formats, maxWidth }) => {
    const dir = path.join(docsDir, folder);
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir, { recursive: true }).sort()
      .map((name) => path.join(dir, name))
      .filter((file) => fs.statSync(file).isFile())
      .flatMap((file) => {
        const header = readHeader(fs.readFileSync(file));
        if (header && formats.includes(header.format) && header.width <= maxWidth) return [];
        const found = header ? `${header.format} ${header.width} px wide` : 'unreadable';
        return [{ file, screenshot, problem: `${found}, not ${formats.join(' or ')} at most ${maxWidth} px wide` }];
      });
  });
}

/**
 * Reads an image or video's format and width from its header.
 * @param {Buffer} bytes The file.
 * @returns {{ format: string, width: number } | undefined} Its format (image-size's name for an image,
 *   such as `webp` or `jpg`, or `mp4`) and width, or nothing for a file neither reads.
 */
function readHeader(bytes) {
  try {
    const { type, width } = imageSize(bytes);
    return { format: type, width };
  } catch {
    const width = bytes.toString('latin1', 4, 8) === 'ftyp' ? mp4Width(bytes) : undefined;
    return width === undefined ? undefined : { format: 'mp4', width };
  }
}

/**
 * Reads an MP4's width: the widest of its tracks' headers (`moov` › `trak` › `tkhd`).
 * @param {Buffer} bytes The file.
 * @returns {number | undefined} The width.
 */
function mp4Width(bytes) {
  const widths = boxes(bytes, 'moov')
    .flatMap((moov) => boxes(moov, 'trak'))
    .flatMap((trak) => boxes(trak, 'tkhd'))
    // The width and height end the track header, each 16.16 fixed point.
    .map((tkhd) => tkhd.readUInt32BE(tkhd.length - 8) / 0x10000);
  return widths.length > 0 ? Math.max(...widths) : undefined;
}

/**
 * Finds the MP4 boxes of one type among the boxes laid end to end in some bytes.
 * @param {Buffer} bytes A file, or the contents of a box.
 * @param {string} type The box type.
 * @returns {Buffer[]} The contents of each box of that type.
 */
function boxes(bytes, type) {
  const found = [];
  // Sizes 0 (to the end) and 1 (64-bit) only mark a last or huge `mdat`, so the search stops there.
  for (let at = 0, size; at + 8 <= bytes.length && (size = bytes.readUInt32BE(at)) >= 8; at += size) {
    if (bytes.toString('latin1', at + 4, at + 8) === type) found.push(bytes.subarray(at + 8, at + size));
  }
  return found;
}
