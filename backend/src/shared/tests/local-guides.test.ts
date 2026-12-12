import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import request from 'supertest';
import { registerLocalGuides } from '../routes/local-guides.js';
import { securityHeaders } from '../utils/security-headers.js';

/**
 * A docs folder laid out like LANcade's, with a page that has to stay private.
 * @returns The folder's path.
 */
function docsFolder(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-'));
  fs.mkdirSync(path.join(dir, 'games', 'screenshots'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'videos'));
  fs.writeFileSync(path.join(dir, 'games', 'quickfire.html'), '<style>p{}</style><p>Quick Fire</p>');
  fs.writeFileSync(path.join(dir, 'games', 'screenshots', 'lobby.jpg'), 'jpg');
  fs.writeFileSync(path.join(dir, 'videos', 'quickfire.mp4'), '0123456789');
  fs.writeFileSync(path.join(dir, 'icon.png'), 'png');
  fs.writeFileSync(path.join(dir, 'feedback.html'), 'needs the internet');
  return dir;
}

describe('local guides', () => {
  const app = express();
  beforeAll(() => {
    app.use(securityHeaders(false));
    registerLocalGuides(app, docsFolder());
    app.use((_req, res) => res.status(418).send('fell through'));
  });

  it("serves the games' guides, their screenshots and the icon they show", async () => {
    expect((await request(app).get('/docs/games/quickfire.html')).text).toContain('Quick Fire');
    expect((await request(app).get('/docs/games/screenshots/lobby.jpg')).status).toBe(200);
    expect((await request(app).get('/docs/icon.png')).status).toBe(200);
  });

  it('lets the guides keep their own inline styles, but run no scripts', async () => {
    const csp: string = (await request(app).get('/docs/games/quickfire.html')).headers['content-security-policy'];
    expect(csp.split('; ')).toContain("style-src 'unsafe-inline'");
    expect(csp.split('; ')).toContain("script-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it('serves the demo videos in parts, as phones ask for them', async () => {
    const res = await request(app).get('/docs/videos/quickfire.mp4').set('Range', 'bytes=2-5');
    expect(res.status).toBe(206);
    expect(res.headers['content-range']).toBe('bytes 2-5/10');
  });

  it('serves nothing else from the docs folder, and answers a missing file itself', async () => {
    for (const url of ['/docs/feedback.html', '/docs/games/missing.html', '/docs/games/../feedback.html', '/docs/videos/%2e%2e/feedback.html']) {
      const res = await request(app).get(url);
      expect(res.status, url).toBe(404);
      expect(res.text, url).not.toContain('needs the internet');
    }
  });
});
