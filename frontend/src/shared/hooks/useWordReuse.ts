import { useCallback, useEffect, useState } from 'react';
import { getWordReuse, setWordReuse } from '../utils/api';

/**
 * Whether words from earlier games are blocked, read from and saved to the server.
 * @param accessKey Game Master access key, or "" when not the Game Master.
 * @returns Whether earlier words are blocked, and a function to change it.
 */
export function useWordReuse(accessKey: string): [boolean, (blocked: boolean) => void] {
  const [blocked, setBlocked] = useState(true);

  useEffect(() => {
    if (!accessKey) return;
    getWordReuse(accessKey)
      .then((reply) => { if (reply.ok && typeof reply.data.enabled === 'boolean') setBlocked(reply.data.enabled); })
      .catch(() => { /* keep the default */ });
  }, [accessKey]);

  const change = useCallback((next: boolean) => {
    setBlocked(next);
    if (accessKey) setWordReuse(next, accessKey).catch(() => { /* the next read corrects it */ });
  }, [accessKey]);

  return [blocked, change];
}
