import { LOCAL_DOCS_PATH } from '@lancade/shared';

/** Where each game's full guide lives: the tutorial pages on the LANcade website. */
const GUIDES = 'https://ltmdum.github.io/LANcade/games';

/**
 * The full guide to a game, with screenshots and every rule.
 * @param gameId The game's ID.
 * @param local Whether to use the server's own copy (captive-portal mode, with no internet).
 * @returns The guide's address.
 */
export function fullGuideUrl(gameId: string, local = false): string {
  return `${local ? `${LOCAL_DOCS_PATH}/games` : GUIDES}/${gameId}.html`;
}
