import { inject } from 'vitest';
import { checkPayload } from './schemas.js';
import { PayloadShapes, replyKey } from './shapes.js';

/** The shapes of the payloads the current case has read. */
let shapes = new PayloadShapes();

/**
 * A reply's media type, without parameters such as `charset`.
 * @param response The reply.
 * @returns The media type, e.g. `application/json`, or null if it has none.
 */
export function mediaType(response: Response): string | null {
  return response.headers.get('content-type')?.split(';')[0].trim() ?? null;
}

/**
 * Check a JSON payload against its key's type in the payload table, and record its shape.
 * @param key The payload key.
 * @param value The parsed payload.
 * @throws If it doesn't match, failing the case.
 */
function recordJson(key: string, value: unknown): void {
  checkPayload(inject('payloadDefinitions'), key, value);
  shapes.addJson(key, value);
}

/**
 * Record a reply the case received: its JSON body, checked and its shape recorded, or
 * for any other body only its media type. Replies to `POST /__test/clock` aren't recorded.
 * @param method The request's method.
 * @param path The request's path and query.
 * @param response The reply.
 * @param body Its parsed body, if it is JSON.
 */
export function recordReply(method: string, path: string, response: Response, body?: unknown): void {
  recordPayload(method, path, response.status, mediaType(response), body);
}

/**
 * Record a reply by its parts, as `recordReply` does: a JSON body checked and its shape
 * recorded, or for any other body only its media type.
 * @param method The request's method.
 * @param path The request's path and query.
 * @param status The reply's status.
 * @param type Its media type, without parameters, or null if it has none.
 * @param body Its parsed body, if it is JSON.
 */
export function recordPayload(method: string, path: string, status: number, type: string | null, body?: unknown): void {
  const key = replyKey(method, path, status);
  if (!key) return;
  if (type === 'application/json') recordJson(key, body);
  else shapes.addMediaType(key, type);
}

/**
 * Record an event-stream event the case read, checking it against its type.
 * @param name The event's name, e.g. `state`.
 * @param data Its parsed data.
 */
export function recordEvent(name: string, data: unknown): void {
  recordJson(name, data);
}

/**
 * Leave a route or event out of the current case's shapes, when no fixture or
 * read pick can make its shape the same on every run.
 * @param key The payload key, e.g. `GET /api/state 200` or `state`.
 * @param reason Why its shape can't be made stable, shown in the snapshot.
 */
export function leaveOutOfShapes(key: string, reason: string): void {
  shapes.leaveOut(key, reason);
}

/**
 * Take the shapes the case read, starting afresh for the next case.
 * @returns The shapes, as the case's snapshot shows them, or `''` if it read none.
 */
export function takeShapes(): string {
  const taken = shapes.render();
  shapes = new PayloadShapes();
  return taken;
}
