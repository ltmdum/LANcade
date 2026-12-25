/**
 * Check if an IP address is on the LAN: private (RFC 1918 IPv4, loopback, IPv6
 * unique-local or link-local), or in 192.0.2.0/24: a beacon's hotspot uses this
 * documentation range, never on the internet, so Android runs its connectivity
 * check there. IPv6-mapped IPv4 addresses are unwrapped first.
 * @param address IP address string.
 * @returns True if the address is on the LAN.
 */
export function isLanAddress(address: string | undefined): boolean {
  if (!address) {
    return false;
  }
  let ip = address;
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  if (ip === '127.0.0.1' || ip === '::1') {
    return true;
  }
  if (ip.startsWith('fd') || ip.startsWith('fc') || ip.startsWith('fe80:')) {
    return true;
  }
  const parts = ip.split('.').map((part) => parseInt(part, 10));
  if (parts.length === 4) {
    if (parts[0] === 10) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 0 && parts[2] === 2) return true;
  }
  return false;
}
