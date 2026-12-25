import { describe, it, expect } from 'vitest';
import { isLanAddress } from '../utils/lan-address.js';

describe('isLanAddress', () => {
  it.each([
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.0.10',
    '127.0.0.1',
    '::1',
    '::ffff:192.168.1.5',
    'fd12:3456::1',
    'fe80::1',
  ])('treats %s as on the LAN', (ip) => {
    expect(isLanAddress(ip)).toBe(true);
  });

  it('treats 192.0.2.0/24, the documentation range a beacon hotspot uses, as on the LAN', () => {
    const ips = ['192.0.2.1', '::ffff:192.0.2.254', '192.0.3.1', '192.1.2.1'];
    expect(ips.map((ip) => isLanAddress(ip))).toEqual([true, true, false, false]);
  });

  it.each([undefined, '', '8.8.8.8', '172.15.0.1', '172.32.0.1', '100.64.0.1', '0.0.0.0', '::'])(
    'treats %s as off the LAN',
    (ip) => {
      expect(isLanAddress(ip)).toBe(false);
    },
  );
});
