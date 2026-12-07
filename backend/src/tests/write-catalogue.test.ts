import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { writeCatalogueFromArgs } from '../write-catalogue.js';
import { gameRegistry } from '../plugins/games.js';

describe('writing the game catalogue at build time', () => {
  it('writes every registered game to the file named on the command line', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'catalogue-')), 'catalogue.json');

    writeCatalogueFromArgs(['node', 'write-catalogue.js', file]);

    const ids = JSON.parse(fs.readFileSync(file, 'utf-8')).games.map((game: { id: string }) => game.id);
    expect(ids).toEqual(gameRegistry.getAllRegisteredIds());
  });
});
