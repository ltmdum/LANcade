import express, { RequestHandler } from 'express';

/**
 * Parses JSON request bodies of up to 10 KB. Compressed bodies are refused (415): LANcade's pages
 * never send them, and inflating one is a way to tie up the server.
 */
export function jsonBody(): RequestHandler {
  return express.json({ limit: '10kb', inflate: false });
}
