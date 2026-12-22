#!/usr/bin/env node

/**
 * Fails when a screenshot, demo video or still in docs/ isn't at the settings that
 * shrink-media.js encodes with. Reads each file's header itself, so CI needs no ffmpeg.
 *
 *   node scripts/check-media.js [docs folder]
 */

import path from 'path';
import { mediaOverSettings } from './media.js';

const docsDir = process.argv[2] ?? path.join(import.meta.dirname, '..', 'docs');
const over = mediaOverSettings(docsDir);
for (const { file, problem } of over) console.log(`${path.relative(process.cwd(), file)}: ${problem}`);
if (over.length > 0) {
  console.log('Run node scripts/shrink-media.js to shrink them.');
  process.exit(1);
}
