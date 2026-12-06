import { safeCompare } from './safe-compare.js';

export type AccessLevel = 'gameMaster' | 'player';

/**
 * Constant-time comparison of a candidate key against the Game Master and player keys.
 * @param candidate Raw key value from a request.
 * @param gameMasterKey Server-generated Game Master key.
 * @param playerKey Server-generated player key.
 * @returns Access level the key grants, or null when it does not match either.
 */
export function classifyAccessKey(
  candidate: unknown,
  gameMasterKey: string,
  playerKey: string,
): AccessLevel | null {
  if (typeof candidate !== 'string') return null;
  if (candidate.length !== gameMasterKey.length || candidate.length !== playerKey.length) {
    return null;
  }
  if (safeCompare(candidate, gameMasterKey)) return 'gameMaster';
  if (safeCompare(candidate, playerKey)) return 'player';
  return null;
}
