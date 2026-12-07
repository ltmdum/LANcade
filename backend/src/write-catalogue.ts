import { pathToFileURL } from 'url';
import { gameRegistry } from './plugins/games.js';
import { writeGameCatalogue } from './plugins/catalogue.js';

/**
 * Build step: write the catalogue of every game to the file named on the
 * command line (see the root package.json's build script).
 * @param argv Command-line arguments; the third is the file to write.
 */
export function writeCatalogueFromArgs(argv: string[]): void {
  writeGameCatalogue(argv[2] ?? 'catalogue.json', gameRegistry.listAllGames());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeCatalogueFromArgs(process.argv);
