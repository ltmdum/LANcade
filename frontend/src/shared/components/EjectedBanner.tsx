import { Notice } from './Notice';

/**
 * Banner shown above the Join form to someone the Game Master has ejected, so they
 * know why they are back at the start.
 */
export function EjectedBanner() {
  return <Notice tone="warning">The Game Master ejected you from the game.</Notice>;
}
