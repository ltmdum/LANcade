import { spawnSync } from 'child_process';
import path from 'path';
import { describe, it, expect } from 'vitest';

const FILTER = path.join(import.meta.dirname, '..', 'stale-bundles.jq');
/** Whether jq is installed, as on CI's runners, where `publish` runs the filter through `gh api --jq`. */
const HAS_JQ = spawnSync('jq', ['--version']).status === 0;

/**
 * A release as GitHub's API lists it.
 * @param {number} day Its day in December, which orders the releases.
 * @param {string[]} assets Its files' names.
 * @returns {object} The release.
 */
function release(day, assets = []) {
  return {
    tag_name: `bundle-${day}`,
    created_at: `2026-12-${String(day).padStart(2, '0')}T00:00:00Z`,
    assets: assets.map((name) => ({ name })),
  };
}

describe.skipIf(!HAS_JQ)('the releases publish deletes', () => {
  it('are all but the ten newest and the two newest signed, whichever download was signed', () => {
    const releases = [
      release(1, ['lancade-bundle.tar.gz.minisig']),
      release(2, ['lancade-bundle.tar.gz.minisig']),
      release(3, ['lancade-server-linux-arm64.tar.gz.minisig']),
      release(4),
      ...Array.from({ length: 10 }, (_, i) => release(5 + i)),
      { tag_name: 'v1.0', created_at: '2026-01-01T00:00:00Z', assets: [] },
    ];

    const { stdout } = spawnSync('jq', ['-r', '-f', FILTER], { input: JSON.stringify(releases), encoding: 'utf-8' });

    expect(stdout.split('\n').filter(Boolean)).toEqual(['bundle-4', 'bundle-1']);
  });
});
