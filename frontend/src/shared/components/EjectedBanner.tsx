import { Notice } from './Notice';

/**
 * Banner shown above the Join form to someone the admin has ejected, so they
 * know why they are back at the start.
 */
export function EjectedBanner() {
  return <Notice tone="warning">The admin ejected you from the game.</Notice>;
}
