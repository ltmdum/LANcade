import { useState } from 'react';

/** How long a round lasts, as the Game Master set it. */
export interface RoundTimer {
  minutes: number;
  seconds: number;
  set: (minutes: number, seconds: number) => void;
}

/**
 * How long each round lasts, starting from the game's default and going back to it when the
 * game changes.
 * @param gameId The game chosen.
 * @param defaultTimer The game's default round length, as zero-padded minutes and seconds.
 * @returns The round length and a function to change it.
 */
export function useRoundTimer(gameId: string, defaultTimer?: { minutes: string; seconds: string }): RoundTimer {
  const defaultMinutes = Number(defaultTimer?.minutes ?? 1);
  const defaultSeconds = Number(defaultTimer?.seconds ?? 30);
  // Which game and default a set time belongs to, so a new game starts from its own default in
  // the same render, never a render late.
  const key = `${gameId}:${defaultMinutes}:${defaultSeconds}`;
  const [time, setTime] = useState({ key, minutes: defaultMinutes, seconds: defaultSeconds });
  const current = time.key === key ? time : { key, minutes: defaultMinutes, seconds: defaultSeconds };
  if (current !== time) setTime(current);

  return { minutes: current.minutes, seconds: current.seconds, set: (minutes, seconds) => setTime({ key, minutes, seconds }) };
}

/**
 * Show a round length the short way, e.g. "1:30" or "0:20".
 * @param minutes Whole minutes.
 * @param seconds Seconds past the minute.
 * @returns The length as m:ss.
 */
export function formatRoundTime(minutes: number, seconds: number): string {
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
