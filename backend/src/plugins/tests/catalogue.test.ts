import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import express, { Request, Response } from 'express';
import request from 'supertest';
import { gameRegistry } from '../games.js';
import { buildGameCatalogue, catalogueEntry, registerCatalogueRoute, writeGameCatalogue } from '../catalogue.js';
import type { GameDefinition } from '../types.js';

const DOCS_VIDEOS = path.resolve(import.meta.dirname, '../../../../docs/videos');

/**
 * A game definition with just enough to describe it.
 * @param overrides Fields to change.
 * @returns Game definition.
 */
function definition(overrides: Partial<GameDefinition> = {}): GameDefinition {
  return {
    id: 'sample',
    name: 'Family: Sample',
    about: { family: 'Family', shortName: 'Sample', tagline: 'A sample game', howToPlay: ['One', 'Two', 'Three'], icon: '<svg/>', medals: true },
    factory: () => { throw new Error('not used'); },
    ...overrides,
  };
}

describe('game catalogue', () => {
  describe.each(gameRegistry.listAllGames().map((game) => [game.id, game] as const))('%s', (_id, game) => {
    it('says what it is in a short name and one line', () => {
      expect(game.about.shortName.length).toBeGreaterThan(0);
      expect(game.name).toContain(game.about.shortName);
      expect(game.about.tagline.length).toBeGreaterThan(0);
      expect(game.about.tagline.length).toBeLessThanOrEqual(45);
    });

    it('names its family only when the short name leaves it out', () => {
      if (game.about.family) expect(game.name).toBe(`${game.about.family}: ${game.about.shortName}`);
      else expect(game.name).toBe(game.about.shortName);
    });

    it('explains how to play in three short lines', () => {
      expect(game.about.howToPlay).toHaveLength(3);
      for (const line of game.about.howToPlay) expect(line.length).toBeLessThanOrEqual(55);
    });

    it('has a line icon that screens can colour', () => {
      expect(game.about.icon).toMatch(/^<svg [^>]*viewBox="0 0 24 24"[^>]*stroke="currentColor"[^>]*>.+<\/svg>$/);
    });

    it("links any video to a file published from docs/videos, with the still the app's tiles show", () => {
      const name = game.about.videoUrl?.match(/^https:\/\/ltmdum\.github\.io\/LANcade\/videos\/(\w+)\.mp4$/)?.[1];
      if (!game.about.videoUrl) return;
      expect(name && fs.existsSync(path.join(DOCS_VIDEOS, `${name}.mp4`))).toBeTruthy();
      expect(fs.existsSync(path.join(DOCS_VIDEOS, `${name}.jpg`))).toBe(true);
    });
  });

  it('describes a game with its players, defaulting to one or more', () => {
    expect(catalogueEntry(definition())).toEqual({
      id: 'sample', name: 'Family: Sample', family: 'Family', shortName: 'Sample', tagline: 'A sample game',
      howToPlay: ['One', 'Two', 'Three'], icon: '<svg/>', medals: true, minPlayers: 1,
    });
    expect(catalogueEntry(definition({ minPlayers: 2, maxPlayers: 20 }))).toMatchObject({ minPlayers: 2, maxPlayers: 20 });
  });

  it("gives a game's demo video the still published beside it", () => {
    const entry = catalogueEntry(definition({ about: { ...definition().about, videoUrl: 'https://ltmdum.github.io/LANcade/videos/sample.mp4' } }));
    expect(entry.posterUrl).toBe('https://ltmdum.github.io/LANcade/videos/sample.jpg');
  });

  it('keeps the games in the order given', () => {
    const ids = buildGameCatalogue([definition({ id: 'b' }), definition({ id: 'a' })]).map((entry) => entry.id);
    expect(ids).toEqual(['b', 'a']);
  });

  it('writes every game to a file for host apps', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'catalogue-')), 'nested', 'catalogue.json');

    writeGameCatalogue(file, [definition()]);

    expect(JSON.parse(fs.readFileSync(file, 'utf-8'))).toEqual({ games: [catalogueEntry(definition())] });
  });

  describe('route', () => {
    /**
     * Key check used in place of the server's: only `KEY` passes.
     * @param req Express request.
     * @param res Express response.
     * @returns True when the request was rejected.
     */
    function rejectUnlessPlayer(req: Request, res: Response): boolean {
      if (req.query.key === 'KEY') return false;
      res.status(401).json({ error: 'unauthorized' });
      return true;
    }

    const app = express();
    registerCatalogueRoute(app, { getGames: () => [definition()], rejectUnlessPlayer });

    it('describes the games players can play', async () => {
      const res = await request(app).get('/api/catalogue?key=KEY');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ games: [catalogueEntry(definition())] });
    });

    it('needs a valid key', async () => {
      expect((await request(app).get('/api/catalogue')).status).toBe(401);
    });

    it("points the videos at the server's own copies in captive-portal mode, where there is no internet", async () => {
      const local = express();
      const games = [
        definition({ about: { ...definition().about, videoUrl: 'https://ltmdum.github.io/LANcade/videos/sample.mp4' } }),
        definition({ id: 'novideo' }),
      ];
      registerCatalogueRoute(local, { getGames: () => games, rejectUnlessPlayer, localVideos: true });
      const res = await request(local).get('/api/catalogue?key=KEY');
      expect(res.body.games[0].videoUrl).toBe('/docs/videos/sample.mp4');
      expect(res.body.games[0].posterUrl).toBe('/docs/videos/sample.jpg');
      expect(res.body.games[1].videoUrl).toBeUndefined();
      expect(res.body.games[1].posterUrl).toBeUndefined();
    });
  });
});
