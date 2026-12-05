import { Notice } from './Notice';

/**
 * Banner shown to a waiting player: someone who joined while a round was
 * being played, and watches until it ends.
 */
export function WaitingBanner() {
  return <Notice tone="accent">You'll join at the start of the next round.</Notice>;
}
