import express, { RequestHandler } from 'express';

/**
 * Serves the files in a folder. A folder is answered as a missing file, never redirected to or
 * served by its `index.html`, and a missing file, or a path the folder refuses, falls through to
 * the next route. A range no file can satisfy is passed on as an error with status 416.
 * @param dir The folder.
 * @returns Express middleware.
 */
export function staticFiles(dir: string): RequestHandler {
  return express.static(dir, { redirect: false, index: false });
}
