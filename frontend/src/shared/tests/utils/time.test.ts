import { describe, it, expect, vi, afterEach } from 'vitest';
import { getLocalRoundEnd } from '../../utils/time';

describe('getLocalRoundEnd', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shifts the server deadline onto the client clock', () => {
    expect(getLocalRoundEnd(100000, 60000, 5000)).toBe(105000);
  });

  it('handles a client clock that is behind the server', () => {
    expect(getLocalRoundEnd(100000, 60000, -3000)).toBe(97000);
  });

  it('falls back to a full duration from now when there is no server deadline', () => {
    vi.useFakeTimers();
    vi.setSystemTime(50000);

    expect(getLocalRoundEnd(null, 60000, 5000)).toBe(110000);
  });
});
