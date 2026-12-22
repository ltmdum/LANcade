import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { rawRequest, sendRaw, startServer } from '../harness/index.js';

/** The files the frontend build publishes at the site root. */
const PUBLIC_DIR = fileURLToPath(new URL('../../frontend/public/', import.meta.url));

describe('root static files', () => {
  it('serves every file the frontend publishes at the site root, the favicon the page links to among them', async () => {
    const server = await startServer({ STATIC_DIR: PUBLIC_DIR });
    const published = new Set(['favicon.png', ...fs.readdirSync(PUBLIC_DIR)]);

    for (const name of published) {
      const response = await sendRaw(server, rawRequest(`GET /${name} HTTP/1.1`));
      expect(response.status, name).toBe(200);
      expect(response.body.equals(fs.readFileSync(path.join(PUBLIC_DIR, name))), name).toBe(true);
    }
  });
});
