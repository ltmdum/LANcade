import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ROOT_STATIC_FILES } from '../utils/root-static-files.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const frontendPublic = path.resolve(here, '..', '..', '..', '..', 'frontend', 'public');

describe('ROOT_STATIC_FILES', () => {
  it('serves the favicon the page links to', () => {
    expect(ROOT_STATIC_FILES).toContain('/favicon.png');
  });

  it('serves every file the frontend publishes at the site root', () => {
    const published = fs.readdirSync(frontendPublic).map((name) => `/${name}`);
    expect(published.length).toBeGreaterThan(0);
    for (const file of published) {
      expect(ROOT_STATIC_FILES).toContain(file);
    }
  });
});
