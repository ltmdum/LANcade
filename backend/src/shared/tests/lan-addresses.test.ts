import { describe, it, expect } from 'vitest';
import type { NetworkInterfaceInfo } from 'os';
import { chooseLanAddresses } from '../utils/lan-addresses.js';

/**
 * A network interface table, as `os.networkInterfaces()` gives it, from interface names and IPv4 addresses.
 * @param table Each interface's IPv4 address.
 * @returns The table.
 */
function interfaces(table: Record<string, string>): Record<string, NetworkInterfaceInfo[]> {
  return Object.fromEntries(Object.entries(table).map(([name, address]) => [name, [
    { address, netmask: '255.255.255.0', family: 'IPv4', mac: '00:00:00:00:00:00', internal: false, cidr: `${address}/24` },
  ]]));
}

describe('chooseLanAddresses', () => {
  it("puts an iPhone's hotspot first, and never its 10.x mobile-data address", () => {
    expect(chooseLanAddresses(interfaces({ pdp_ip0: '10.120.4.7', bridge100: '172.20.10.1' }))).toEqual(['172.20.10.1']);
  });

  it("puts an Android phone's hotspot first, and never its mobile data", () => {
    expect(chooseLanAddresses(interfaces({ rmnet_data0: '10.66.1.9', ap0: '192.168.43.1' }))).toEqual(['192.168.43.1']);
    expect(chooseLanAddresses(interfaces({ ccmni1: '10.12.0.4', swlan0: '192.168.200.1', wlan0: '192.168.1.20' }))).toEqual(['192.168.200.1', '192.168.1.20']);
  });

  it('never listens on mobile data or a VPN, even with nothing else', () => {
    const offNetwork = interfaces({
      pdp_ip0: '10.1.1.1', rmnet_data2: '10.2.2.2', ccmni0: '10.3.3.3', wwan0: '10.4.4.4', ppp0: '10.5.5.5',
      utun3: '10.6.6.6', ipsec0: '10.7.7.7', tun0: '10.8.0.2', wg0: '10.9.9.9', tailscale0: '10.10.10.10', zt5u4y6k: '10.147.17.3',
    });
    expect(chooseLanAddresses(offNetwork)).toEqual([]);
  });

  it("prefers a laptop's Wi-Fi, then Ethernet, then a container network, leaving out its VPN", () => {
    const laptop = interfaces({ docker0: '172.17.0.1', tun0: '10.8.0.5', enp3s0: '192.168.0.50', wlp2s0: '192.168.0.201' });
    expect(chooseLanAddresses(laptop)).toEqual(['192.168.0.201', '192.168.0.50', '172.17.0.1']);
  });

  it('leaves out loopback, IPv6 and public addresses', () => {
    const table = interfaces({ wlan0: '203.0.113.5', eth0: '192.168.1.4' });
    table.lo = [{ address: '127.0.0.1', netmask: '255.0.0.0', family: 'IPv4', mac: '00:00:00:00:00:00', internal: true, cidr: '127.0.0.1/8' }];
    table.eth0.push({ address: 'fe80::1', netmask: 'ffff:ffff:ffff:ffff::', family: 'IPv6', mac: '00:00:00:00:00:00', internal: false, cidr: 'fe80::1/64', scopeid: 2 });
    expect(chooseLanAddresses(table)).toEqual(['192.168.1.4']);
  });
});
