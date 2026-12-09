import { Notice } from './Notice';

/**
 * Banner shown above the Join form to someone the Game Master has ejected, so they
 * know why they are back at the start.
 */
export function EjectedBanner() {
  return <Notice tone="danger">The Game Master ejected you from the game. You can join again.</Notice>;
}
