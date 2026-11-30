/**
 * Files the frontend build publishes at the site root (from `frontend/public`).
 * Requests for anything else outside `/assets` count as failed access attempts,
 * so every root file the page loads must be listed here.
 */
export const ROOT_STATIC_FILES = [
  '/favicon.png',
  '/icon.png',
  '/favicon.ico',
  '/favicon.svg',
  '/robots.txt',
  '/manifest.json',
];
