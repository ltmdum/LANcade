import net from 'net';
import { isLanAddress } from './lan-address.js';

/** Code at the start of the error thrown when no LAN is available. */
export const NO_LAN_NETWORK = 'NO_LAN_NETWORK';

/**
 * Determine which address the server should bind to. The server only ever
 * listens on a single private LAN (or loopback) address, never on every
 * network, and refuses to start when there is no LAN.
 * @param explicitHost HOST env var value, or null if not set. Must be a
 *   private or loopback IP address.
 * @param lanAddresses Private IPv4 addresses discovered on the machine, best first.
 * @returns Address to bind to.
 * @throws When HOST isn't a private/loopback IP, or no LAN address exists.
 */
export function resolveBindAddress(
  explicitHost: string | null,
  lanAddresses: string[]
): string {
  if (explicitHost) {
    if (net.isIP(explicitHost) === 0 || !isLanAddress(explicitHost)) {
      throw new Error(
        `HOST must be a private network, loopback or 192.0.2.x IP address (got "${explicitHost}"). ` +
        'LANcade never listens on every network or on public addresses.'
      );
    }
    return explicitHost;
  }

  if (lanAddresses.length === 0) {
    throw new Error(
      `${NO_LAN_NETWORK}: No local network found, so the server did not start. ` +
      'Connect to Wi-Fi or turn on a hotspot, then start the server again.'
    );
  }
  return lanAddresses[0];
}
