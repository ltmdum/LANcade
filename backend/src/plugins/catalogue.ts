import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import type { AccessRefusal, CatalogueResponse, GameCatalogueEntry } from '@lancade/shared';
import type { GameDefinition } from './types.js';
import { demoPoster, localDemoVideo } from './demo-video.js';

/**
 * Everything a screen can show about a game, from its definition.
 * @param definition Game definition.
 * @returns Its catalogue entry.
 */
export function catalogueEntry(definition: GameDefinition): GameCatalogueEntry {
  const { id, name, about, minPlayers = 1, maxPlayers } = definition;
  const posterUrl = about.videoUrl && demoPoster(about.videoUrl);
  return { id, name, ...about, minPlayers, ...(maxPlayers === undefined ? {} : { maxPlayers }), ...(posterUrl ? { posterUrl } : {}) };
}

/**
 * The game catalogue: an entry for each game, in the order given.
 * @param definitions Game definitions.
 * @returns Catalogue entries.
 */
export function buildGameCatalogue(definitions: GameDefinition[]): GameCatalogueEntry[] {
  return definitions.map(catalogueEntry);
}

export interface CatalogueRouteOptions {
  /**
   * The games players can play here.
   * @returns Enabled game definitions, in order.
   */
  getGames: () => GameDefinition[];
  /**
   * Reject the request unless it carries a valid key.
   * @returns True when a rejection response was already sent.
   */
  rejectUnlessPlayer: (req: Request, res: Response<AccessRefusal>) => boolean;
  /** Point the videos at the server's own copies (on an offline host). */
  localVideos?: boolean;
}

/**
 * A catalogue entry with its video, and the video's still, at the server's own copies.
 * @param entry Catalogue entry.
 * @returns The entry, its video and still (if any) served locally.
 */
function withLocalVideo(entry: GameCatalogueEntry): GameCatalogueEntry {
  if (!entry.videoUrl) return entry;
  return { ...entry, videoUrl: localDemoVideo(entry.videoUrl), ...(entry.posterUrl ? { posterUrl: localDemoVideo(entry.posterUrl) } : {}) };
}

/**
 * Register `GET /api/catalogue`, which describes each game players can play
 * here, for the lobby's game cards and the How to play sheet. It doesn't change
 * while the server runs, so pages fetch it once.
 * @param app Express app to register the route on.
 * @param options Where the games come from, and the key check.
 */
export function registerCatalogueRoute(app: Express, options: CatalogueRouteOptions): void {
  app.get('/api/catalogue', (req: Request, res: Response<CatalogueResponse | AccessRefusal>) => {
    if (options.rejectUnlessPlayer(req, res)) return;
    const games = buildGameCatalogue(options.getGames());
    res.json({ games: options.localVideos ? games.map(withLocalVideo) : games });
  });
}

/**
 * Write the catalogue of every game to a JSON file, so a host app that
 * bundles the server can show the games before the server starts.
 * @param file Path of the file to write.
 * @param definitions Every game definition.
 */
export function writeGameCatalogue(file: string, definitions: GameDefinition[]): void {
  const catalogue: CatalogueResponse = { games: buildGameCatalogue(definitions) };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(catalogue, null, 2)}\n`);
}
