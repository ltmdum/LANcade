import { describe, it, expect, inject } from 'vitest';
import { checkPayload } from '../schemas.js';

const definitions = inject('payloadDefinitions');

describe('the payload check', () => {
  it("passes a payload of its key's type, and fails one whose key has no entry", () => {
    const ada = { playerId: 'a', name: 'Ada', waiting: false };
    expect(() => checkPayload(definitions, 'POST /api/players/join 200', ada)).not.toThrow();
    expect(() => checkPayload(definitions, 'GET /api/unmapped 404', { error: 'not_found' }))
      .toThrow('No payload type for GET /api/unmapped 404');
  });

  it('fails a key the type does not declare, a missing required key and a wrong JSON type, naming each', () => {
    const check = () => checkPayload(definitions, 'POST /api/players/join 200', { playerId: 'a', waiting: 'no', extra: 1 });

    expect(check).toThrow('POST /api/players/join 200 is not a JoinPlayerResponse:');
    expect(check).toThrow("$: must have required property 'name'");
    expect(check).toThrow('$: must NOT have additional properties (extra)');
    expect(check).toThrow('$.waiting: must be boolean');
  });
});
