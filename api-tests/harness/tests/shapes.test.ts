import { describe, it, expect } from 'vitest';
import { PayloadShapes, replyKey } from '../shapes.js';

describe('payload shapes', () => {
  it('merges payloads with the same key, marking keys some lack as optional and listing the types seen', () => {
    const shapes = new PayloadShapes();

    shapes.addJson('GET /api/state 200', { gameMasterId: null, round: { letters: 'ABC' }, olympics: { gold: 1 } });
    shapes.addJson('GET /api/state 200', { gameMasterId: 'Ada', round: null });

    expect(shapes.render()).toBe(`GET /api/state 200: {
  gameMasterId: string | null
  olympics?: {
    gold: number
  }
  round: {
    letters: string
  } | null
}`);
  });

  it('merges every element of an array into one shape, and writes an array always empty as []', () => {
    const shapes = new PayloadShapes();

    shapes.addJson('state', { players: [{ id: 'a', ready: true }, { id: 'b' }], picks: [1, 'two'], words: [] });
    shapes.addJson('state', { players: [], picks: [], words: [] });

    expect(shapes.render()).toBe(`state: {
  picks: (string | number)[]
  players: {
    id: string
    ready?: boolean
  }[]
  words: []
}`);
  });

  it('collapses keys that are server IDs into one <id> entry, and quotes keys that are not names', () => {
    const shapes = new PayloadShapes();

    shapes.addJson('state', { scores: { '0123456789abcdef': 3, fedcba9876543210: 4 }, votes: {}, 'page-1': true });
    shapes.addJson('state', { scores: {}, votes: {}, 'page-1': false });

    expect(shapes.render()).toBe(`state: {
  "page-1": boolean
  scores: {
    <id>?: number
  }
  votes: {}
}`);
  });

  it('records only the media type of a payload that is not JSON', () => {
    const shapes = new PayloadShapes();

    shapes.addMediaType('GET /p/:key 200', 'text/html');
    shapes.addMediaType('POST /api/heartbeat 204', null);

    expect(shapes.render()).toBe('GET /p/:key 200: text/html\nPOST /api/heartbeat 204: (no media type)');
  });

  it('leaves a key out only with a reason, which it writes in place of the shape', () => {
    const shapes = new PayloadShapes();

    shapes.leaveOut('state', 'the bot picks its word at random');
    shapes.addJson('state', { word: 'APPLE' });

    expect(shapes.render()).toBe('state: left out (the bot picks its word at random)');
    expect(() => shapes.leaveOut('handover', ' ')).toThrow('handover');
  });
});

describe('payload keys', () => {
  it("names a reply by its method, route pattern and status, and records no reply to the test server's clock", () => {
    expect(replyKey('GET', '/api/state?key=ABC', 200)).toBe('GET /api/state 200');
    expect(replyKey('GET', '/p/ABCDEF', 200)).toBe('GET /p/:key 200');
    expect(replyKey('POST', '/__test/clock', 200)).toBeNull();
  });
});
