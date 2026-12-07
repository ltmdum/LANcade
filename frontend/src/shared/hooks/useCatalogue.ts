import { useEffect, useState } from 'react';
import type { GameCatalogueEntry } from '@lancade/shared';
import { getCatalogue } from '../utils/api';

/**
 * Fetch the catalogue of enabled games once, for the game picker and game cards.
 * @param accessKey Player or Game Master access key.
 * @returns Each enabled game's catalogue entry, in the server's order; empty until it arrives.
 */
export function useCatalogue(accessKey: string): GameCatalogueEntry[] {
  const [games, setGames] = useState<GameCatalogueEntry[]>([]);
  useEffect(() => {
    if (!accessKey) return;
    let cancelled = false;
    getCatalogue(accessKey)
      .then(({ response, data }) => {
        if (!cancelled && response.ok && Array.isArray(data?.games)) setGames(data.games);
      })
      .catch(() => { /* the cards fall back to the game's name */ });
    return () => { cancelled = true; };
  }, [accessKey]);
  return games;
}
