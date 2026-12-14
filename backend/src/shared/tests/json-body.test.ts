import { describe, it, expect } from 'vitest';
import { gzipSync } from 'node:zlib';
import express from 'express';
import request from 'supertest';
import { jsonBody } from '../utils/json-body';

describe('jsonBody', () => {
  it('refuses compressed request bodies', async () => {
    const app = express();
    app.use(jsonBody());
    app.post('/echo', (req, res) => res.json(req.body));

    const res = await request(app)
      .post('/echo')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'gzip')
      .serialize((body) => body)
      .send(gzipSync(JSON.stringify({ name: 'Ann' })));

    expect(res.status).toBe(415);
  });
});
