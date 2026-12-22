import { describe, it, expect } from 'vitest';
import compareOnly from '../compare-only.js';

describe('snapshots in a run against another server', () => {
  it('are never written or removed, since only Node writes them', async () => {
    await expect(compareOnly.saveSnapshotFile('x.test.ts.snap')).rejects.toThrow('only written from Node');
    await expect(compareOnly.removeSnapshotFile('x.test.ts.snap')).rejects.toThrow('only written from Node');
  });
});
