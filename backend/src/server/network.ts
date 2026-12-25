import os from 'os';
import { isLanAddress } from '../shared/utils/lan-address.js';

/**
 * Count the number of leading 1-bits in a dotted-decimal netmask.
 * @param netmask Dotted-decimal netmask (e.g. "255.255.255.0").
 * @returns CIDR prefix length (e.g. 24), or 0 if invalid.
 */
function netmaskToCidr(netmask: string): number {
  const parts = netmask.split('.').map(Number);
  if (parts.length !== 4) return 0;
  let bits = 0;
  for (const octet of parts) {
    bits += (octet >>> 0).toString(2).split('1').length - 1;
  }
  return bits;
}

/**
 * Warn if any private interface is on a suspiciously large subnet.
 * Home networks are typically /24 (254 hosts). Subnets larger than /22
 * (~1022 hosts) suggest a public, shared, or enterprise network where
 * untrusted devices may be present.
 */
export function warnIfUntrustedNetwork(): void {
  const interfaces = os.networkInterfaces();
  for (const [name, ifaceEntries] of Object.entries(interfaces)) {
    for (const entry of ifaceEntries || []) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      if (!isLanAddress(entry.address)) continue;

      const cidr = netmaskToCidr(entry.netmask);
      if (cidr > 0 && cidr < 22) {
        console.warn(
          `WARNING: Interface ${name} (${entry.address}/${cidr}) is on a large subnet.`
        );
        console.warn(
          'This may indicate a public or shared network. Ensure you trust all devices on this network.'
        );
      }
    }
  }
}
