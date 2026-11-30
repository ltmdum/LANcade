import { describe, it, expect } from 'vitest';
import { resolveBindAddress, NO_LAN_NETWORK } from '../utils/resolve-bind-addresses.js';

describe('resolveBindAddress', () => {
  it('uses the first LAN address when no explicit HOST is set', () => {
    expect(resolveBindAddress(null, ['192.168.1.10', '10.0.0.5'])).toBe('192.168.1.10');
  });

  it('refuses to start when no LAN address is available', () => {
    expect(() => resolveBindAddress(null, [])).toThrow(NO_LAN_NETWORK);
  });

  it('explains how to fix a missing LAN in the error', () => {
    expect(() => resolveBindAddress(null, [])).toThrow(/Wi-Fi or turn on a hotspot/);
  });

  it.each(['192.168.1.5', '10.0.0.5', '172.20.10.1', '127.0.0.1'])(
    'accepts HOST=%s (private or loopback)',
    (host) => {
      expect(resolveBindAddress(host, ['192.168.1.1'])).toBe(host);
    },
  );

  it('uses a valid explicit HOST even with no discovered LAN addresses', () => {
    expect(resolveBindAddress('127.0.0.1', [])).toBe('127.0.0.1');
  });

  it.each([
    ['0.0.0.0', 'every IPv4 network'],
    ['::', 'every network'],
    ['8.8.8.8', 'a public address'],
    ['100.64.0.1', 'a carrier-grade NAT address'],
    ['localhost', 'a hostname'],
    ['fdevil.example', 'a hostname that looks like an IPv6 prefix'],
  ])('rejects HOST=%s (%s)', (host) => {
    expect(() => resolveBindAddress(host, ['192.168.1.1'])).toThrow(/HOST must be/);
  });
});
