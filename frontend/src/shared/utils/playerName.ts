import { joinPlayer } from './api';

/** The outcome of joining or changing name: the saved player, or what went wrong. */
export type NameResult =
  | { ok: true; playerId: string; name: string }
  | { ok: false; error: string };

/**
 * Join under a name, or change this device's player's name, and remember it on this device.
 * @param name The name typed.
 * @param playerId This device's player id, or "" to join as someone new.
 * @param key Access key from the invite URL.
 * @returns The saved player, or a message saying what went wrong.
 */
export async function submitPlayerName(name: string, playerId: string, key: string): Promise<NameResult> {
  if (!name.trim()) return { ok: false, error: 'Enter a name to join.' };
  if (!key) return { ok: false, error: 'Open this app from a valid invite link.' };
  try {
    const reply = await joinPlayer(name, playerId || null, key);
    if (reply.response.status === 401) return { ok: false, error: 'Invalid invite link.' };
    if (reply.response.status === 409) return { ok: false, error: 'That name is taken. Pick another.' };
    if (!reply.ok) return { ok: false, error: 'Could not join as player.' };
    const { data } = reply;
    localStorage.setItem('playerId', data.playerId);
    localStorage.setItem('playerName', data.name);
    return { ok: true, playerId: data.playerId, name: data.name };
  } catch {
    return { ok: false, error: 'Could not join as player.' };
  }
}
