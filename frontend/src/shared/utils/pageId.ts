/**
 * A random id this page picks when it loads, sent with its live connection
 * and heartbeats, so the host can tell the Game Master's own page reconnecting from
 * another device trying to become Game Master. Not secret, and never shown.
 */
export const PAGE_ID = `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
