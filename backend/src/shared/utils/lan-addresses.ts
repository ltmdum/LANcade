import type { NetworkInterfaceInfo } from 'os';
import { isLanAddress } from './lan-address.js';

/**
 * Mobile data and VPN interfaces. Their addresses can be private (a carrier's or a VPN's `10.x`)
 * while reaching strangers on the same carrier or VPN, so the server never listens on them.
 */
const OFF_NETWORK = /^(pdp_ip|rmnet|ccmni|wwan|ppp|utun|ipsec|tun|wg|tailscale|zt)/;

/** The phone's own hotspot (iPhone `bridge100`, Android `ap0` / `swlan0` / `softap0`): players join it. */
const HOTSPOT = /^(bridge100|ap\d|swlan|softap)/;

/**
 * Score a local interface, so the address players can most likely reach sorts first.
 * @param name OS interface name (e.g. "wlan0", "bridge100", "docker0").
 * @param address IPv4 address.
 * @returns Score; higher is better.
 */
function scoreLanInterface(name: string, address: string): number {
  const lower = name.toLowerCase();
  // A hotspot is what players connect to; its address always ends in .1.
  if (HOTSPOT.test(lower)) return 100;
  let score = 0;
  if (/^(wlan|wlp|wi-?fi|en0$)/.test(lower)) score += 40;
  else if (/^(eth|enp|en[1-9])/.test(lower)) score += 30;
  // Virtual and container networks: allowed (nothing outside the computer reaches them) but last.
  if (/^(docker|br-|veth|virbr|tap)/.test(lower)) score -= 50;
  // 192.168.x.x is the most common home network range
  if (address.startsWith('192.168.')) score += 20;
  else if (address.startsWith('10.')) score += 5;
  // Addresses ending in .1 are usually the router, not this computer
  if (address.endsWith('.1')) score -= 15;
  return score;
}

/**
 * The local network addresses the server may listen on, best first: the phone's hotspot, then
 * Wi-Fi, then Ethernet, then anything else private. Mobile data and VPNs are never included.
 * @param interfaces Network interfaces, as `os.networkInterfaces()` gives them.
 * @returns IPv4 addresses, best first; empty when there's no local network.
 */
export function chooseLanAddresses(interfaces: NodeJS.Dict<NetworkInterfaceInfo[]>): string[] {
  const entries: { address: string; score: number }[] = [];
  for (const [name, ifaceEntries] of Object.entries(interfaces)) {
    if (OFF_NETWORK.test(name.toLowerCase())) continue;
    for (const entry of ifaceEntries || []) {
      if (entry.family !== 'IPv4' || entry.internal || !isLanAddress(entry.address)) continue;
      entries.push({ address: entry.address, score: scoreLanInterface(name, entry.address) });
    }
  }
  entries.sort((a, b) => b.score - a.score);
  return Array.from(new Set(entries.map((e) => e.address)));
}
