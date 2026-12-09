/** Where each game's full guide lives: the tutorial pages on the LANcade website. */
const GUIDES = 'https://ltmdum.github.io/LANcade/games';

/**
 * The full guide to a game, with screenshots and every rule.
 * @param gameId The game's ID.
 * @returns The guide's address.
 */
export function fullGuideUrl(gameId: string): string {
  return `${GUIDES}/${gameId}.html`;
}
