import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express, { Request, Response } from 'express';
import request from 'supertest';
import { fileURLToPath } from 'url';
import { jsonBody } from '../utils/json-body';
import { answerError } from '../../server/page-routes';

/**
 * Create a minimal Express app with the server's JSON body parser, a route that
 * throws, a route that echoes the body, a route that sends a file, and the server's
 * global error handler.
 */
function createAppWithErrorHandler() {
  const app = express();
  app.use(jsonBody());

  app.get('/explode', (_req: Request, _res: Response) => {
    throw new Error('something broke internally');
  });
  app.post('/echo', (req: Request, res: Response) => res.json(req.body));
  app.get('/file', (_req: Request, res: Response) => res.sendFile(fileURLToPath(import.meta.url)));

  app.use(answerError);

  return app;
}

describe('global error handler', () => {
  // The handler logs each unexpected error.
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 500 with generic JSON error', async () => {
    const res = await request(createAppWithErrorHandler()).get('/explode');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });

  it('does not leak stack traces in the response', async () => {
    const res = await request(createAppWithErrorHandler()).get('/explode');
    const text = JSON.stringify(res.body);
    expect(text).not.toContain('Error');
    expect(text).not.toContain('stack');
    expect(text).not.toContain('.ts');
    expect(text).not.toContain('.js');
  });

  it('returns JSON content type', async () => {
    const res = await request(createAppWithErrorHandler()).get('/explode');
    expect(res.headers['content-type']).toMatch(/application\/json/);
  });

  it('answers a body the JSON parser refuses with its 4xx', async () => {
    const app = createAppWithErrorHandler();

    const res = await request(app).post('/echo').set('Content-Type', 'application/json').send('{"name":');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_json' });
  });

  it("answers a range the file can't satisfy with 416", async () => {
    const res = await request(createAppWithErrorHandler()).get('/file').set('Range', 'bytes=99999999-');

    expect(res.status).toBe(416);
    expect(res.body).toEqual({ error: 'range_not_satisfiable' });
  });
});
