import { useEffect, useState } from 'react';
import type { GameCatalogueEntry } from '@lancade/shared';
import { getCatalogue } from '../utils/api';

/**
 * Fetch the catalogue of enabled games once, for the lobby's game cards.
 * @param accessKey Player or Game Master access key.
 * @returns Each enabled game's catalogue entry, in the server's order; empty until it arrives.
 */
export function useCatalogue(accessKey: string): GameCatalogueEntry[] {
  const [games, setGames] = useState<GameCatalogueEntry[]>([]);
  useEffect(() => {
    if (!accessKey) return;
    let cancelled = false;
    getCatalogue(accessKey)
      .then((reply) => {
        if (!cancelled && reply.ok && Array.isArray(reply.data.games)) setGames(reply.data.games);
      })
      .catch(() => { /* the cards fall back to the game's name */ });
    return () => { cancelled = true; };
  }, [accessKey]);
  return games;
}
